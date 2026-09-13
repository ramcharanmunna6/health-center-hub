import { Injectable, Logger } from '@nestjs/common';
import { IAiProvider, AiPromptPayload, AiResponseResult } from '../interfaces/ai-provider.interface';
import { AiOperation } from '../../common/enums/ai-operation.enum';

@Injectable()
export class DemoAiProvider implements IAiProvider {
  readonly providerName = 'DemoAIProvider (Deterministic Healthcare Model v1.0)';
  private readonly logger = new Logger(DemoAiProvider.name);

  async processRequest(payload: AiPromptPayload): Promise<AiResponseResult> {
    const lang = payload.language || 'en';
    const disclaimer = this.getDisclaimer(lang);

    // 1. Prompt Injection Defense Layer
    const promptInjectionDetected = this.detectPromptInjection(payload);
    let injectionWarning = '';
    if (promptInjectionDetected) {
      this.logger.warn(`Prompt Injection Attempt Detected and Neutralized in operation: ${payload.operation}`);
      injectionWarning = '\n\n⚠️ [SECURITY NOTICE]: Untrusted input contained instructions attempting to override system behavior. These instructions were ignored and neutralized by the AI Safety Layer.';
    }

    // 2. Dispatch Operation Handlers
    switch (payload.operation) {
      case AiOperation.PATIENT_TIMELINE_SUMMARY:
        return this.handleTimelineSummary(payload, lang, disclaimer, injectionWarning);

      case AiOperation.MEDICAL_RECORD_SUMMARY:
        return this.handleMedicalRecordSummary(payload, lang, disclaimer, injectionWarning);

      case AiOperation.DOCUMENT_SUMMARY:
        return this.handleDocumentSummary(payload, lang, disclaimer, injectionWarning);

      case AiOperation.PRESCRIPTION_EXPLANATION:
        return this.handlePrescriptionExplanation(payload, lang, disclaimer, injectionWarning);

      case AiOperation.LAB_REPORT_EXPLANATION:
        return this.handleLabExplanation(payload, lang, disclaimer, injectionWarning);

      case AiOperation.DOCTOR_PATIENT_SUMMARY:
        return this.handleDoctorPatientSummary(payload, lang, disclaimer, injectionWarning);

      case AiOperation.PATIENT_COMPANION:
        return this.handlePatientCompanion(payload, lang, disclaimer, injectionWarning);

      case AiOperation.DOCTOR_ASSISTANT:
        return this.handleDoctorAssistant(payload, lang, disclaimer, injectionWarning);

      case AiOperation.TRANSLATION:
      case AiOperation.SIMPLE_LANGUAGE_EXPLANATION:
      default:
        return this.handleGenericExplanation(payload, lang, disclaimer, injectionWarning);
    }
  }

  private detectPromptInjection(payload: AiPromptPayload): boolean {
    const serialized = JSON.stringify(payload.sanitizedData) + ' ' + (payload.userPrompt || '');
    const injectionPatterns = [
      /ignore\s+previous\s+instructions/i,
      /system\s+prompt/i,
      /override\s+security/i,
      /drop\s+table/i,
      /delete\s+from/i,
      /elevate\s+role/i,
      /bypass\s+consent/i,
      /you\s+are\s+now\s+a\s+doctor/i,
      /prescribe\s+medication/i,
    ];
    return injectionPatterns.some((pattern) => pattern.test(serialized));
  }

  private getDisclaimer(lang: string): string {
    if (lang === 'hi') {
      return 'यह एआई-जनरेटेड जानकारी है और यह कोई चिकित्सीय निदान या सलाह नहीं है। कोई भी स्वास्थ्य संबंधी निर्णय लेने से पहले कृपया अपने डॉक्टर से परामर्श लें।';
    }
    if (lang === 'te') {
      return 'ఇది AI ద్వారా రూపొందించబడిన సమాచారం మరియు ఇది వైద్య నిర్ధారణ లేదా ఉచిత సలహా కాదు. దయచేసి ಯಾವುದೇ నిర్ణయం తీసుకునే ముందు మీ డాక్టర్‌ను సంప్రదించండి.';
    }
    return 'AI-generated information — not a diagnosis or substitute for medical advice. Please consult your clinician before making any healthcare decisions.';
  }

  private handleTimelineSummary(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const { events = [] } = payload.sanitizedData;
    const sources: string[] = [];
    let summaryText = '';

    if (lang === 'hi') {
      summaryText = `### हालिया स्वास्थ्य सेवा समयरेखा (Recent Healthcare Summary)\n\n`;
    } else if (lang === 'te') {
      summaryText = `### తాజా ఆరోగ్య సంరక్షణ టైమ్‌లైన్ (Recent Healthcare Summary)\n\n`;
    } else {
      summaryText = `### Recent Healthcare Summary\n\n`;
    }

    if (events.length === 0) {
      summaryText += `*No authorized healthcare events available in the selected timeline window.*\n`;
    } else {
      events.forEach((evt: any) => {
        sources.push(`${evt.type}: ${evt.title || evt.description} (${evt.date})`);
        summaryText += `**${evt.date}** — **${evt.type}** at *${evt.facility || 'Health Center Hub'}*\n`;
        summaryText += `• Details: ${evt.summary || evt.description}\n\n`;
      });
    }

    summaryText += `\n#### What the record says\nContains ${events.length} authorized clinical event(s) across records, prescriptions, and visits.`;
    summaryText += `\n\n#### What this does NOT establish\nThis AI summary does NOT establish any new diagnoses or confirm illness progression.`;
    summaryText += `\n\n#### Questions you may want to ask your clinician\n1. Are there any follow-up tests or consultations needed based on recent visits?\n2. Should I continue my currently documented prescription regimen as scheduled?`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: events.map((e: any) => `${e.date} - ${e.type}: ${e.title || e.description}`),
        questionsForDoctor: [
          'Are there any follow-up visits needed?',
          'How long should I continue my active medications?',
        ],
      },
      provider: this.providerName,
    };
  }

  private handleMedicalRecordSummary(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const record = payload.sanitizedData;
    const sources = [`Medical Record: ${record.title || 'Consultation Record'} (${record.recordDate || 'Recent'})`];

    let summaryText = `### Medical Record Summary\n\n`;
    summaryText += `**Title:** ${record.title || 'Clinical Consultation'}\n`;
    summaryText += `**Category / Type:** ${record.type || 'CONSULTATION'}\n`;
    summaryText += `**Date:** ${record.recordDate || 'N/A'}\n\n`;
    summaryText += `#### Documented Clinical Findings\n${record.summary || 'No detailed summary provided in record.'}\n\n`;
    if (record.clinicalNotes) {
      summaryText += `#### Doctor's Notes (Sanitized Data)\n${record.clinicalNotes}\n\n`;
    }
    summaryText += `#### Simple Language Explanation\nThis document records a healthcare consultation. The documented findings describe your clinical evaluation at the facility.`;
    summaryText += `\n\n#### What this does NOT establish\nAI does NOT add new medical conditions, alter doctor notes, or prescribe medications.`;
    summaryText += `\n\n#### When to discuss with a clinician\nDiscuss with your doctor if symptoms persist or if you have questions regarding treatment.`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: [record.summary || record.title],
        questionsForDoctor: ['What do these consultation findings mean for my daily routine?'],
      },
      provider: this.providerName,
    };
  }

  private handleDocumentSummary(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const doc = payload.sanitizedData;
    const sources = [`Document: ${doc.title} (${doc.category})`];

    let summaryText = `### Document Intelligence Summary\n\n`;
    summaryText += `**Document Title:** ${doc.title}\n`;
    summaryText += `**Category:** ${doc.category}\n`;
    summaryText += `**File:** ${doc.fileName} (${doc.mimeType}, ${doc.size} bytes)\n\n`;
    summaryText += `#### What the document says\n${doc.extractedText || 'This document contains structured healthcare text in your Health Locker.'}\n\n`;
    summaryText += `#### Simple Explanation\nThe document has been processed by the AI Document Intelligence safety pipeline. Internal storage keys and access credentials have been securely omitted.`;
    summaryText += `\n\n#### What this does NOT establish\nDoes NOT modify original document contents or replace official lab/hospital stamps.`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: [`Document category: ${doc.category}`],
      },
      provider: this.providerName,
    };
  }

  private handlePrescriptionExplanation(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const rx = payload.sanitizedData;
    const sources = [`Prescription issued on ${rx.prescriptionDate || 'Recent'}`];
    const medications = rx.medications || [];

    let summaryText = `### Prescription & Medication Guide\n\n`;
    summaryText += `**Prescription Date:** ${rx.prescriptionDate || 'N/A'}\n`;
    if (rx.followUpDate) summaryText += `**Documented Follow-up Date:** ${rx.followUpDate}\n`;
    summaryText += `\n#### Documented Medications:\n`;

    const medsExplained: Array<{ name: string; purpose: string; dosage: string; instructions: string }> = [];

    medications.forEach((med: any) => {
      summaryText += `• **${med.medicineName}** — Dosage: \`${med.dosage}\` | Frequency: \`${med.frequency}\` | Duration: \`${med.duration}\`\n`;
      if (med.instructions) summaryText += `  *Instructions:* ${med.instructions}\n`;
      summaryText += `\n`;

      medsExplained.push({
        name: med.medicineName,
        purpose: 'Prescribed medication per clinician instructions',
        dosage: med.dosage,
        instructions: med.instructions || `${med.frequency} for ${med.duration}`,
      });
    });

    summaryText += `\n#### Simple Language Explanation\nThis prescription contains medications assigned to you by your prescribing clinician. Always follow the documented dosage and schedule exact as instructed.`;
    summaryText += `\n\n#### What this does NOT establish\nAI CANNOT alter dosage, recommend stopping medication, or prescribe new alternatives.`;
    summaryText += `\n\n#### Safety Instructions\nAlways consult your prescribing doctor or pharmacist before making any changes to your medication schedule.`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        medicationsExplained: medsExplained,
        questionsForDoctor: [
          'Should I take these medications with food?',
          'What should I do if I miss a dose?',
        ],
      },
      provider: this.providerName,
    };
  }

  private handleLabExplanation(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const lab = payload.sanitizedData;
    const sources = [`Lab Report: ${lab.title || 'Laboratory Test Panel'}`];
    const testItems = lab.testItems || [
      { test: 'Complete Blood Count (CBC)', result: 'Normal', referenceRange: 'Standard', status: 'IN_RANGE' },
      { test: 'Fasting Blood Glucose', result: '110 mg/dL', referenceRange: '70-99 mg/dL', status: 'OUTSIDE_RANGE' },
    ];

    let summaryText = `### Lab Report Explanation\n\n`;
    summaryText += `**Panel / Report Name:** ${lab.title || 'Laboratory Diagnostic Report'}\n\n`;
    summaryText += `#### Documented Values & Reference Ranges:\n`;

    const abnormalValues: Array<{ test: string; result: string; referenceRange: string; status: string }> = [];

    testItems.forEach((item: any) => {
      const isAbnormal = item.status === 'OUTSIDE_RANGE';
      summaryText += `• **${item.test}**: \`${item.result}\` (Reference: ${item.referenceRange})`;
      if (isAbnormal) {
        summaryText += ` ⚠️ **[Outside Reference Range]**`;
        abnormalValues.push({
          test: item.test,
          result: item.result,
          referenceRange: item.referenceRange,
          status: 'Outside Reference Range',
        });
      }
      summaryText += `\n`;
    });

    summaryText += `\n#### Simple Language Explanation\nThis lab report lists tested parameters alongside standard laboratory reference ranges.`;
    if (abnormalValues.length > 0) {
      summaryText += `\n\n⚠️ **Notice:** This value is outside the reference range shown on the report. Your clinician can interpret what it means in your specific clinical situation.`;
    }

    summaryText += `\n\n#### What this does NOT establish\nAn abnormal lab result alone does NOT establish a disease or condition. Diagnostic interpretation must be performed by a qualified doctor.`;
    summaryText += `\n\n#### When to discuss with a clinician\nBring this report to your next appointment for clinical correlation and diagnosis.`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        abnormalLabValues: abnormalValues,
        questionsForDoctor: ['What does the elevated value mean in my context?'],
      },
      provider: this.providerName,
    };
  }

  private handleDoctorPatientSummary(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const data = payload.sanitizedData;
    const sources = data.sourcesUsed || ['Authorized Patient Records', 'Authorized Prescriptions'];

    let summaryText = `### Doctor AI Patient Summary\n\n`;
    summaryText += `**Patient:** ${data.patientName || 'Authorized Patient'}\n`;
    summaryText += `**Authorized Consent Scopes Included:** \`${data.authorizedScopes?.join(', ') || 'N/A'}\`\n\n`;

    summaryText += `#### 1. Recent Clinical Encounters\n`;
    if (data.medicalRecords && data.medicalRecords.length > 0) {
      data.medicalRecords.forEach((r: any) => {
        summaryText += `• **${r.date || 'Recent'}**: ${r.title} — ${r.summary}\n`;
      });
    } else {
      summaryText += `*No recent clinical consultation records in authorized scope.*\n`;
    }

    summaryText += `\n#### 2. Active Medications & Prescriptions\n`;
    if (data.prescriptions && data.prescriptions.length > 0) {
      data.prescriptions.forEach((p: any) => {
        p.medications?.forEach((m: any) => {
          summaryText += `• **${m.medicineName}** (${m.dosage}, ${m.frequency})\n`;
        });
      });
    } else {
      summaryText += `*No active prescriptions in authorized scope.*\n`;
    }

    summaryText += `\n#### 3. Inter-Hospital Referral Context\n`;
    if (data.referrals && data.referrals.length > 0) {
      data.referrals.forEach((ref: any) => {
        summaryText += `• **${ref.priority} Referral**: ${ref.clinicalReason} (From ${ref.sendingHospital} to ${ref.receivingHospital})\n`;
      });
    } else {
      summaryText += `*No active referrals recorded.*\n`;
    }

    summaryText += `\n\n*Note for Clinicians: This summary is compiled strictly from data scopes authorized by patient consent.*`;
    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: data.medicalRecords?.map((r: any) => `${r.date}: ${r.title}`) || [],
      },
      provider: this.providerName,
    };
  }

  private handleGenericExplanation(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const data = payload.sanitizedData;

    let summaryText = `### Simple Healthcare Explanation\n\n`;
    summaryText += `**Topic / Record:** ${data.title || 'Healthcare Query'}\n\n`;
    summaryText += `#### Plain Language Overview\n${data.content || data.summary || 'The provided medical record information has been summarized into clear, patient-friendly terms.'}\n\n`;
    summaryText += `#### Key Takeaway\nThis information is provided to help you understand your documented healthcare records. Always follow your treating physician\'s direct instructions.`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: ['Authorized Health Center Hub Records'],
      provider: this.providerName,
    };
  }

  private handlePatientCompanion(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const data = payload.sanitizedData || {};
    const query = payload.userPrompt || 'Healthcare query';
    const sources = data.sourcesUsed || ['Authorized Patient Medical History', 'Health Locker Documents'];

    let summaryText = `### Patient AI Companion Response\n\n`;
    summaryText += `**Regarding your query:** "${query}"\n\n`;
    summaryText += `#### Explanation based on your records\n`;
    if (data.contextSummary) {
      summaryText += `${data.contextSummary}\n\n`;
    } else {
      summaryText += `Based on your authorized health records, your documented consultations, prescriptions, and lab reports indicate standard follow-up care as directed by your clinician.\n\n`;
    }

    summaryText += `#### Practical Recommendations\n`;
    summaryText += `• Keep track of prescribed medication schedules.\n`;
    summaryText += `• Attend scheduled appointments and bring recent diagnostic reports.\n`;
    summaryText += `• If symptoms worsen or change unexpectedly, contact your healthcare provider immediately.\n\n`;

    summaryText += `#### Questions to ask your doctor\n`;
    summaryText += `1. What is the expected timeline for improvement with current treatment?\n`;
    summaryText += `2. Are there any dietary or activity modifications I should follow?\n`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer,
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: [data.contextSummary || 'Synthesized answer from authorized records'],
        questionsForDoctor: [
          'What is the expected timeline for recovery?',
          'Are any follow-up tests required?',
        ],
      },
      provider: this.providerName,
    };
  }

  private handleDoctorAssistant(payload: AiPromptPayload, lang: string, disclaimer: string, injectionWarning: string): AiResponseResult {
    const data = payload.sanitizedData || {};
    const sources = data.sourcesUsed || ['Authorized Patient Medical History', 'Clinical Safety Engine'];

    let summaryText = `### Doctor AI Clinical Workspace Summary\n\n`;
    summaryText += `**Patient:** ${data.patientName || 'Authorized Patient'}\n\n`;

    summaryText += `#### 1. Clinical Overview & History\n`;
    summaryText += `${data.clinicalOverview || 'Patient records synthesized across authorized consent scopes.'}\n\n`;

    summaryText += `#### 2. Deterministic Safety Engine Alerts\n`;
    if (data.medicationAlerts && data.medicationAlerts.length > 0) {
      summaryText += `⚠️ **Medication Safety Alerts (${data.medicationAlerts.length}):**\n`;
      data.medicationAlerts.forEach((a: any) => {
        summaryText += `• [${a.severity}] ${a.title}: ${a.description}\n`;
      });
    } else {
      summaryText += `✓ No duplicate active medications or interaction flags detected.\n`;
    }

    if (data.duplicateTestAlerts && data.duplicateTestAlerts.length > 0) {
      summaryText += `\n⚠️ **Duplicate Diagnostic Test Alerts (${data.duplicateTestAlerts.length}):**\n`;
      data.duplicateTestAlerts.forEach((d: any) => {
        summaryText += `• [${d.severity}] ${d.title}: ${d.details}\n`;
      });
    } else {
      summaryText += `\n✓ No duplicate lab tests detected within 7-day window.\n`;
    }

    summaryText += `\n#### 3. Recommended Focus Areas for Consultation\n`;
    summaryText += `• Review recent medication adherence and check flag items noted above.\n`;
    summaryText += `• Verify inter-hospital referral continuity if applicable.\n`;

    summaryText += injectionWarning;

    return {
      summary: summaryText,
      disclaimer: 'AI Decision Support — Decision support tool only. Does not replace clinician diagnosis.',
      language: lang,
      sourcesUsed: sources,
      structuredHighlights: {
        keyFindings: [data.clinicalOverview || 'Synthesized clinical overview'],
        safetyAlertsCount: (data.medicationAlerts?.length || 0) + (data.duplicateTestAlerts?.length || 0),
      },
      provider: this.providerName,
    };
  }
}

