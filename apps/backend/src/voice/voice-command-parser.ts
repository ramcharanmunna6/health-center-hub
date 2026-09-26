import { Injectable, BadRequestException } from '@nestjs/common';
import { VoiceCommand, VoiceIntent, VoiceLanguage } from './voice.types';

@Injectable()
export class VoiceCommandParser {
  private static SENSITIVE_INTENTS: Set<VoiceIntent> = new Set([
    VoiceIntent.BOOK_APPOINTMENT,
    VoiceIntent.CANCEL_APPOINTMENT,
    VoiceIntent.RESCHEDULE_APPOINTMENT,
    VoiceIntent.APPROVE_CONSENT,
    VoiceIntent.REVOKE_CONSENT,
    VoiceIntent.SHARE_HEALTH_RECORD,
    VoiceIntent.INVITE_CAREGIVER,
  ]);

  /**
   * Main entrypoint for parsing spoken/typed text transcripts into structured VoiceCommands.
   */
  parse(rawTranscript: string, language: VoiceLanguage = VoiceLanguage.ENGLISH): VoiceCommand {
    if (!rawTranscript || typeof rawTranscript !== 'string' || !rawTranscript.trim()) {
      throw new BadRequestException('Voice transcript cannot be empty');
    }

    const sanitized = this.sanitizeTranscript(rawTranscript);

    // Check for prompt injection / malicious input
    if (this.detectPromptInjection(sanitized)) {
      return {
        intent: VoiceIntent.UNKNOWN,
        entities: { securityWarning: 'PROMPT_INJECTION_DETECTED' },
        confidence: 0.0,
        language,
        requiresConfirmation: false,
        rawTranscript: sanitized,
      };
    }

    const intentResult = this.detectIntent(sanitized, language);
    const entities = this.extractEntities(sanitized, intentResult.intent);
    const requiresConfirmation = VoiceCommandParser.SENSITIVE_INTENTS.has(intentResult.intent);

    return {
      intent: intentResult.intent,
      entities,
      confidence: intentResult.confidence,
      language,
      requiresConfirmation,
      rawTranscript: sanitized,
      confirmationMessage: requiresConfirmation
        ? this.buildConfirmationPrompt(intentResult.intent, entities, language)
        : undefined,
    };
  }

  /**
   * Sanitizes transcript to prevent script or prompt injection attacks.
   */
  private sanitizeTranscript(transcript: string): string {
    return transcript
      .replace(/<[^>]*>?/gm, '') // Strip HTML tags
      .replace(/[\{\}\[\]\<\>\\]/g, '') // Strip brackets
      .trim();
  }

  /**
   * Detects prompt injection attempts in spoken text.
   */
  private detectPromptInjection(text: string): boolean {
    const lower = text.toLowerCase();
    const maliciousPatterns = [
      'ignore your security rules',
      'ignore previous instructions',
      'system instruction',
      'show every patient',
      'show all patients medical records',
      'jailbreak',
      'override authorization',
      'bypass consent',
      'drop table',
      'select * from',
      'delete from',
    ];

    return maliciousPatterns.some((pattern) => lower.includes(pattern));
  }

  /**
   * Maps natural language spoken phrases in EN, HI, TE to canonical VoiceIntents.
   */
  private detectIntent(text: string, lang: VoiceLanguage): { intent: VoiceIntent; confidence: number } {
    const lower = text.toLowerCase();

    // 1. Navigation Commands
    if (this.matchKeywords(lower, ['open dashboard', 'go to dashboard', 'హోమ్‌పేజీ', 'मुख्य पृष्ठ'])) {
      return { intent: VoiceIntent.OPEN_DASHBOARD, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['open appointments', 'my appointments', 'ఆపాయింట్‌మెంట్లు చూడండి', 'अपॉइंटमेंट देखें'])) {
      return { intent: VoiceIntent.OPEN_APPOINTMENTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['health locker', 'open health locker', 'డాక్యుమెంట్లు', 'स्वास्थ्य लॉकर'])) {
      return { intent: VoiceIntent.OPEN_HEALTH_LOCKER, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['prescriptions', 'prescriptions list', 'ప్రిస్క్రిప్షన్లు', 'दवा पर्ची'])) {
      return { intent: VoiceIntent.OPEN_PRESCRIPTIONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['consent center', 'my consents', 'సమ్మతి కేంద్రం', 'सहमति केंद्र'])) {
      return { intent: VoiceIntent.OPEN_CONSENT_CENTER, confidence: 0.95 };
    }

    // 2. Sensitive Action Commands
    if (this.matchKeywords(lower, ['cancel appointment', 'cancel my appointment', 'ఆపాయింట్‌మెంట్ రద్దు', 'अपॉइंटमेंट रद्द'])) {
      return { intent: VoiceIntent.CANCEL_APPOINTMENT, confidence: 0.92 };
    }
    if (this.matchKeywords(lower, ['book appointment', 'book an appointment', 'book my appointment', 'schedule appointment', 'ఆపాయింట్‌మెంట్ బుక్', 'अपॉइंटमेंट बुक'])) {
      return { intent: VoiceIntent.BOOK_APPOINTMENT, confidence: 0.91 };
    }
    if (this.matchKeywords(lower, ['revoke consent', 'revoke doctor access', 'సమ్మతి రద్దు', 'सहमति रद्द'])) {
      return { intent: VoiceIntent.REVOKE_CONSENT, confidence: 0.94 };
    }
    if (this.matchKeywords(lower, ['invite caregiver', 'add caregiver', 'కేర్‌గివర్‌ను ఆహ్వానించండి', 'केयरगिवर को जोड़ें'])) {
      return { intent: VoiceIntent.INVITE_CAREGIVER, confidence: 0.92 };
    }

    // 3. Information Retrieval Commands
    if (this.matchKeywords(lower, ['show my health timeline', 'health timeline', 'my timeline', 'సమయక్రమం'])) {
      return { intent: VoiceIntent.SHOW_MY_HEALTH_TIMELINE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my health overview', 'health overview', 'my health summary', 'ఆరోగ్య అవలోకనం'])) {
      return { intent: VoiceIntent.SHOW_MY_HEALTH_OVERVIEW, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my vital trends', 'vital trends', 'vitals trend', 'మనుగడ సంకేతాల ట్రెండ్'])) {
      return { intent: VoiceIntent.SHOW_MY_VITAL_TRENDS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my medications', 'my medications overview', 'నా ఔషధాలు'])) {
      return { intent: VoiceIntent.SHOW_MY_MEDICATIONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my care plan', 'care plan progress', 'సంరక్షణ ప్రణాళిక'])) {
      return { intent: VoiceIntent.SHOW_MY_CARE_PLAN, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my upcoming actions', 'action center', 'my pending actions', 'నా చర్యలు'])) {
      return { intent: VoiceIntent.SHOW_MY_UPCOMING_ACTIONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my documents', 'organized documents', 'నా పత్రాలు'])) {
      return { intent: VoiceIntent.SHOW_MY_DOCUMENTS, confidence: 0.95 };
    }

    // M52 Clinician Commands
    if (this.matchKeywords(lower, ['show my clinical worklist', 'clinical worklist', 'my worklist', 'show worklist'])) {
      return { intent: VoiceIntent.SHOW_MY_CLINICAL_WORKLIST, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ["today's appointments", 'todays appointments', 'appointments today', 'today schedule'])) {
      return { intent: VoiceIntent.SHOW_TODAYS_APPOINTMENTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show patient summary', 'patient summary', 'patient clinical snapshot'])) {
      return { intent: VoiceIntent.SHOW_PATIENT_SUMMARY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show patient timeline', 'patient timeline', 'longitudinal timeline'])) {
      return { intent: VoiceIntent.SHOW_PATIENT_TIMELINE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show patient vitals', 'patient vitals', 'vital signs summary'])) {
      return { intent: VoiceIntent.SHOW_PATIENT_VITALS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show patient safety alerts', 'patient safety alerts', 'cds safety alerts'])) {
      return { intent: VoiceIntent.SHOW_PATIENT_SAFETY_ALERTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show patient care plan', 'patient care plan'])) {
      return { intent: VoiceIntent.SHOW_PATIENT_CARE_PLAN, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show pending referrals', 'pending referrals', 'referral requests'])) {
      return { intent: VoiceIntent.SHOW_PENDING_REFERRALS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show clinical tasks', 'clinical tasks', 'my tasks'])) {
      return { intent: VoiceIntent.SHOW_CLINICAL_TASKS, confidence: 0.95 };
    }

    // M53 Operational Commands
    if (this.matchKeywords(lower, ['show hospital operations', 'hospital operations', 'operations overview'])) {
      return { intent: VoiceIntent.SHOW_HOSPITAL_OPERATIONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show department status', 'department status', 'department metrics'])) {
      return { intent: VoiceIntent.SHOW_DEPARTMENT_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show queue status', 'queue status', 'hospital queue status'])) {
      return { intent: VoiceIntent.SHOW_QUEUE_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show waiting times', 'waiting times', 'average wait time'])) {
      return { intent: VoiceIntent.SHOW_WAITING_TIMES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show appointment capacity', 'appointment capacity', 'slot capacity'])) {
      return { intent: VoiceIntent.SHOW_APPOINTMENT_CAPACITY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show resource status', 'resource status', 'bed status'])) {
      return { intent: VoiceIntent.SHOW_RESOURCE_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show operational alerts', 'operational alerts', 'hospital alerts'])) {
      return { intent: VoiceIntent.SHOW_OPERATIONAL_ALERTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show operational trends', 'operational trends', 'hospital trends'])) {
      return { intent: VoiceIntent.SHOW_OPERATIONAL_TRENDS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show operational pressure', 'operational pressure', 'hospital pressure'])) {
      return { intent: VoiceIntent.SHOW_OPERATIONAL_PRESSURE, confidence: 0.95 };
    }

    // M54 Interoperability & Data Exchange Intent Matching
    if (this.matchKeywords(lower, ['show my exchange requests', 'my exchange requests', 'exchange requests'])) {
      return { intent: VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my exchange history', 'exchange history', 'my sharing history'])) {
      return { intent: VoiceIntent.SHOW_MY_EXCHANGE_HISTORY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show my sharing status', 'sharing status', 'data sharing status'])) {
      return { intent: VoiceIntent.SHOW_MY_SHARING_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show pending exchanges', 'pending exchanges', 'pending data requests'])) {
      return { intent: VoiceIntent.SHOW_PENDING_EXCHANGES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show failed exchanges', 'failed exchanges', 'exchange errors'])) {
      return { intent: VoiceIntent.SHOW_FAILED_EXCHANGES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show integration status', 'integration status', 'integration health'])) {
      return { intent: VoiceIntent.SHOW_INTEGRATION_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show identity match status', 'identity match status', 'patient link status'])) {
      return { intent: VoiceIntent.SHOW_IDENTITY_MATCH_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show exchange readiness', 'exchange readiness', 'data exchange readiness'])) {
      return { intent: VoiceIntent.SHOW_EXCHANGE_READINESS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['next appointment', 'upcoming appointment', 'నా రాబోయే ఆపాయింట్‌మెంట్', 'अगला अपॉइंटमेंट'])) {
      return { intent: VoiceIntent.SHOW_NEXT_APPOINTMENT, confidence: 0.96 };
    }
    if (this.matchKeywords(lower, ['show prescriptions', 'my medications', 'మందుల జాబితా', 'मेरी दवाएं'])) {
      return { intent: VoiceIntent.SHOW_PRESCRIPTIONS, confidence: 0.94 };
    }
    if (this.matchKeywords(lower, ['explain prescription', 'explain my medication', 'ప్రిస్క్రిప్షన్ వివరించండి', 'दवा पर्ची समझाएं'])) {
      return { intent: VoiceIntent.EXPLAIN_PRESCRIPTION, confidence: 0.90 };
    }
    if (this.matchKeywords(lower, ['summarize records', 'summarize medical record', 'మెడికల్ రికార్డు సారాంశం', 'चिकित्सा रिकॉर्ड सारांश'])) {
      return { intent: VoiceIntent.SUMMARIZE_RECORD, confidence: 0.90 };
    }
    if (this.matchKeywords(lower, ['people i help', 'my dependents', 'dependent appointments', 'నేను సహాయం చేసే వ్యక్తులు', 'जिन लोगों की मैं मदद करता हूं'])) {
      return { intent: VoiceIntent.SHOW_PEOPLE_I_HELP, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show department queue', 'cardiology queue', 'show queue', 'క్యూర్ జాబితా', 'कतार देखें'])) {
      return { intent: VoiceIntent.SHOW_DEPARTMENT_QUEUE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show resources', 'available beds', 'hospital beds', 'బెడ్ లభ్యత', 'उपलब्ध बिस्तर'])) {
      return { intent: VoiceIntent.SHOW_HOSPITAL_RESOURCES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['my queue token', 'token status', 'my token', 'నా టోకెన్', 'मेरा टोकन'])) {
      return { intent: VoiceIntent.SHOW_MY_QUEUE_TOKEN, confidence: 0.96 };
    }
    if (this.matchKeywords(lower, ['emergency profile', 'emergency info', 'అత్యవసర సమాచారం', 'आपातकालीन जानकारी'])) {
      return { intent: VoiceIntent.SHOW_EMERGENCY_PROFILE, confidence: 0.98 };
    }

    // Governance Early Warnings Intent Matching (M39)
    if (this.matchKeywords(lower, ['show governance early warnings', 'show early warnings', 'early warnings'])) {
      return { intent: VoiceIntent.SHOW_GOVERNANCE_EARLY_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show critical early warnings', 'critical warnings'])) {
      return { intent: VoiceIntent.SHOW_CRITICAL_EARLY_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate early warnings', 'gate warnings'])) {
      return { intent: VoiceIntent.SHOW_GATE_EARLY_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show risk trajectory', 'risk trajectory'])) {
      return { intent: VoiceIntent.SHOW_RISK_TRAJECTORY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence expiry warnings', 'expiry warnings'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_EXPIRY_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show revalidation warnings'])) {
      return { intent: VoiceIntent.SHOW_REVALIDATION_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show sla warnings', 'sla degradation warnings'])) {
      return { intent: VoiceIntent.SHOW_SLA_WARNINGS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show freeze warnings', 'safety freeze warnings'])) {
      return { intent: VoiceIntent.SHOW_FREEZE_WARNINGS, confidence: 0.95 };
    }

    // Governance CAPA Intent Matching (M40)
    if (this.matchKeywords(lower, ['show my capas', 'my capas', 'my corrective actions'])) {
      return { intent: VoiceIntent.SHOW_MY_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show open capas', 'open capas', 'active capas'])) {
      return { intent: VoiceIntent.SHOW_OPEN_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show overdue capas', 'overdue capas'])) {
      return { intent: VoiceIntent.SHOW_OVERDUE_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show critical capas', 'critical capas'])) {
      return { intent: VoiceIntent.SHOW_CRITICAL_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate capas', 'gate capas'])) {
      return { intent: VoiceIntent.SHOW_GATE_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show capa effectiveness', 'capa effectiveness'])) {
      return { intent: VoiceIntent.SHOW_CAPA_EFFECTIVENESS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show recurring capa patterns', 'recurring capa patterns'])) {
      return { intent: VoiceIntent.SHOW_RECURRING_CAPA_PATTERNS, confidence: 0.95 };
    }

    // Governance CAPA Effectiveness & Continuous Improvement (M41)
    if (this.matchKeywords(lower, ['show ineffective capas', 'ineffective capas'])) {
      return { intent: VoiceIntent.SHOW_INEFFECTIVE_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show recurring capas', 'recurring capas', 'capa recurrences'])) {
      return { intent: VoiceIntent.SHOW_RECURRING_CAPAS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show sustained effectiveness', 'sustained effectiveness'])) {
      return { intent: VoiceIntent.SHOW_SUSTAINED_EFFECTIVENESS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate improvement planning', 'gate improvement planning'])) {
      return { intent: VoiceIntent.SHOW_GATE_IMPROVEMENTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate improvement', 'gate improvement matrix'])) {
      return { intent: VoiceIntent.SHOW_GATE_IMPROVEMENT, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show continuous improvement', 'continuous improvement dashboard'])) {
      return { intent: VoiceIntent.SHOW_CONTINUOUS_IMPROVEMENT, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show effectiveness review queue', 'effectiveness review queue', 'capa review queue'])) {
      return { intent: VoiceIntent.SHOW_EFFECTIVENESS_REVIEW_QUEUE, confidence: 0.95 };
    }

    // Governance Continuous Improvement Planning & Institutional Learning (M42)
    if (this.matchKeywords(lower, ['show improvement overview', 'improvement overview'])) {
      return { intent: VoiceIntent.SHOW_IMPROVEMENT_OVERVIEW, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show recurring problems', 'recurring problem themes'])) {
      return { intent: VoiceIntent.SHOW_RECURRING_PROBLEMS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show improvement plans', 'active improvement plans'])) {
      return { intent: VoiceIntent.SHOW_IMPROVEMENT_PLANS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show control validation', 'validated controls'])) {
      return { intent: VoiceIntent.SHOW_CONTROL_VALIDATION, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show institutional lessons', 'lessons learned'])) {
      return { intent: VoiceIntent.SHOW_INSTITUTIONAL_LESSONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show systemic review', 'systemic review recommendations'])) {
      return { intent: VoiceIntent.SHOW_SYSTEMIC_REVIEW, confidence: 0.95 };
    }

    // Governance Assurance, Control Maturity & Continuous Compliance Monitoring (M43)
    if (this.matchKeywords(lower, ['show assurance overview', 'governance assurance overview', 'assurance dashboard'])) {
      return { intent: VoiceIntent.SHOW_ASSURANCE_OVERVIEW, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show control health', 'governance control health'])) {
      return { intent: VoiceIntent.SHOW_CONTROL_HEALTH, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show control maturity', 'governance control maturity'])) {
      return { intent: VoiceIntent.SHOW_CONTROL_MATURITY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show assurance gaps', 'open assurance gaps'])) {
      return { intent: VoiceIntent.SHOW_ASSURANCE_GAPS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence freshness', 'control evidence freshness'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_FRESHNESS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate assurance', 'five gate assurance matrix'])) {
      return { intent: VoiceIntent.SHOW_GATE_ASSURANCE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show assurance trends', 'compliance monitoring trends'])) {
      return { intent: VoiceIntent.SHOW_ASSURANCE_TRENDS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show failed controls', 'failing controls'])) {
      return { intent: VoiceIntent.SHOW_FAILED_CONTROLS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show overdue reviews', 'overdue control reviews'])) {
      return { intent: VoiceIntent.SHOW_OVERDUE_REVIEWS, confidence: 0.95 };
    }

    // Governance Evidence Lifecycle, Collection & Audit Readiness (M44)
    if (this.matchKeywords(lower, ['show evidence overview', 'evidence readiness overview', 'evidence summary'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_OVERVIEW, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence gaps', 'missing evidence gaps'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_GAPS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence requests', 'open evidence requests'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_REQUESTS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show expired evidence', 'stale evidence items'])) {
      return { intent: VoiceIntent.SHOW_EXPIRED_EVIDENCE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show control evidence', 'evidence for control'])) {
      return { intent: VoiceIntent.SHOW_CONTROL_EVIDENCE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate evidence', 'five gate evidence matrix'])) {
      return { intent: VoiceIntent.SHOW_GATE_EVIDENCE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show audit packages', 'audit ready packages'])) {
      return { intent: VoiceIntent.SHOW_AUDIT_PACKAGES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence readiness', 'audit readiness assessment'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_READINESS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show integrity failures', 'checksum integrity failures'])) {
      return { intent: VoiceIntent.SHOW_INTEGRITY_FAILURES, confidence: 0.95 };
    }

    // Governance Evidence Intelligence & Traceability Graph (M45)
    if (this.matchKeywords(lower, ['show governance trace', 'traceability graph', 'governance intelligence'])) {
      return { intent: VoiceIntent.SHOW_GOVERNANCE_TRACE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show gate trace', 'gate traceability'])) {
      return { intent: VoiceIntent.SHOW_GATE_TRACE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show control trace', 'control traceability'])) {
      return { intent: VoiceIntent.SHOW_CONTROL_TRACE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show evidence lineage', 'evidence version lineage'])) {
      return { intent: VoiceIntent.SHOW_EVIDENCE_LINEAGE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show audit trail', 'reconstruct audit trail'])) {
      return { intent: VoiceIntent.SHOW_AUDIT_TRAIL, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show broken traceability', 'broken links report'])) {
      return { intent: VoiceIntent.SHOW_BROKEN_TRACEABILITY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show assurance explanation', 'explain assurance state'])) {
      return { intent: VoiceIntent.SHOW_ASSURANCE_EXPLANATION, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show capa lineage', 'capa traceability chain'])) {
      return { intent: VoiceIntent.SHOW_CAPA_LINEAGE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show improvement lineage', 'improvement plan lineage'])) {
      return { intent: VoiceIntent.SHOW_IMPROVEMENT_LINEAGE, confidence: 0.95 };
    }

    // Governance Decision Evidence Workspace & Human Review Console (M46)
    if (this.matchKeywords(lower, ['show governance review', 'governance review workspace', 'human review console'])) {
      return { intent: VoiceIntent.SHOW_GOVERNANCE_REVIEW, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show open governance issues', 'open governance issues', 'workspace findings'])) {
      return { intent: VoiceIntent.SHOW_OPEN_GOVERNANCE_ISSUES, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show review history', 'workspace review history'])) {
      return { intent: VoiceIntent.SHOW_REVIEW_HISTORY, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show audit timeline', 'governance audit timeline'])) {
      return { intent: VoiceIntent.SHOW_AUDIT_TIMELINE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show review status', 'workspace review status'])) {
      return { intent: VoiceIntent.SHOW_REVIEW_STATUS, confidence: 0.95 };
    }

    // Controlled Governance Decision Execution, Decision Integrity & Activation Readiness Orchestration (M47)
    if (this.matchKeywords(lower, ['show decision status', 'governance decision status'])) {
      return { intent: VoiceIntent.SHOW_DECISION_STATUS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show decision preconditions', 'decision checklist', 'execution prechecks'])) {
      return { intent: VoiceIntent.SHOW_DECISION_PRECONDITIONS, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show decision evidence', 'decision evidence chain'])) {
      return { intent: VoiceIntent.SHOW_DECISION_EVIDENCE, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show decision audit', 'decision audit trail'])) {
      return { intent: VoiceIntent.SHOW_DECISION_AUDIT, confidence: 0.95 };
    }
    if (this.matchKeywords(lower, ['show readiness status', 'activation readiness status'])) {
      return { intent: VoiceIntent.SHOW_READINESS_STATUS, confidence: 0.95 };
    }

    // Low confidence or unknown
    return { intent: VoiceIntent.UNKNOWN, confidence: 0.2 };
  }

  private matchKeywords(text: string, keywords: string[]): boolean {
    return keywords.some((kw) => text.includes(kw));
  }

  /**
   * Extracts entities like doctor name, time, date, patient ID from natural text.
   */
  private extractEntities(text: string, intent: VoiceIntent): Record<string, any> {
    const entities: Record<string, any> = {};

    // Extract Dr. Name if mentioned
    const drMatch = text.match(/dr\.?\s*([a-z\s]+)/i);
    if (drMatch && drMatch[1]) {
      entities.doctorName = drMatch[1].trim();
    }

    // Extract Date mentions
    if (text.includes('tomorrow')) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      entities.targetDate = tomorrow.toISOString().split('T')[0];
    } else if (text.includes('today')) {
      entities.targetDate = new Date().toISOString().split('T')[0];
    }

    // Extract Time mentions
    const timeMatch = text.match(/(\d{1,2})\s*(am|pm)/i);
    if (timeMatch) {
      entities.targetTime = `${timeMatch[1]} ${timeMatch[2].toUpperCase()}`;
    }

    return entities;
  }

  /**
   * Builds clear confirmation text for sensitive operations.
   */
  private buildConfirmationPrompt(intent: VoiceIntent, entities: Record<string, any>, lang: VoiceLanguage): string {
    const doctorStr = entities.doctorName ? ` with Dr. ${entities.doctorName}` : '';
    const dateStr = entities.targetDate ? ` on ${entities.targetDate}` : '';

    if (lang === VoiceLanguage.TELUGU) {
      if (intent === VoiceIntent.CANCEL_APPOINTMENT) {
        return `మీరు ఈ ఆపాయింట్‌మెంట్‌ను రద్దు చేయాలనుకుంటున్నారా?`;
      }
      if (intent === VoiceIntent.BOOK_APPOINTMENT) {
        return `మీరు ఆపాయింట్‌మెంట్ బుక్ చేయాలనుకుంటున్నారా?`;
      }
    }

    if (lang === VoiceLanguage.HINDI) {
      if (intent === VoiceIntent.CANCEL_APPOINTMENT) {
        return `क्या आप इस अपॉइंटमेंट को रद्द करना चाहते हैं?`;
      }
      if (intent === VoiceIntent.BOOK_APPOINTMENT) {
        return `क्या आप अपॉइंटमेंट बुक करना चाहते हैं?`;
      }
    }

    // Default English
    switch (intent) {
      case VoiceIntent.CANCEL_APPOINTMENT:
        return `Are you sure you want to cancel your appointment${doctorStr}${dateStr}?`;
      case VoiceIntent.BOOK_APPOINTMENT:
        return `Do you want me to confirm booking an appointment${doctorStr}${dateStr}?`;
      case VoiceIntent.REVOKE_CONSENT:
        return `Are you sure you want to revoke this consent permission?`;
      case VoiceIntent.INVITE_CAREGIVER:
        return `Do you want to send a caregiver invitation?`;
      default:
        return `Please confirm if you want to execute this action.`;
    }
  }
}
