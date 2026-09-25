import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ClinicalModule } from '../clinical/clinical.module';
import { InteroperabilityModule } from '../interoperability/interoperability.module';
import { AiModule } from '../ai/ai.module';
import { GovernanceReviewService } from './governance-review.service';
import { GovernanceReviewController } from './governance-review.controller';
import { GovernanceDecisionIntegrityService } from './governance-decision-integrity.service';
import { GovernanceDecisionIntegrityController } from './governance-decision-integrity.controller';
import { GovernanceApprovalLedgerService } from './governance-approval-ledger.service';
import { GovernanceApprovalLedgerController } from './governance-approval-ledger.controller';
import { GovernanceEvidenceRevalidationService } from './governance-evidence-revalidation.service';
import { GovernanceEvidenceRevalidationController } from './governance-evidence-revalidation.controller';
import { GovernanceIncidentResponseService } from './governance-incident-response.service';
import { GovernanceIncidentResponseController } from './governance-incident-response.controller';
import { GovernanceRiskIntelligenceService } from './governance-risk-intelligence.service';
import { GovernanceRiskIntelligenceController } from './governance-risk-intelligence.controller';
import { GovernanceEarlyWarningService } from './governance-early-warning.service';
import { GovernanceEarlyWarningController } from './governance-early-warning.controller';
import { GovernanceCapaService } from './governance-capa.service';
import { GovernanceCapaController } from './governance-capa.controller';
import { GovernanceCapaEffectivenessService } from './governance-capa-effectiveness.service';
import { GovernanceCapaEffectivenessController } from './governance-capa-effectiveness.controller';
import { GovernanceImprovementService } from './governance-improvement.service';
import { GovernanceImprovementController } from './governance-improvement.controller';
import { GovernanceAssuranceService } from './governance-assurance.service';
import { GovernanceAssuranceController } from './governance-assurance.controller';
import { GovernanceEvidenceLifecycleService } from './governance-evidence-lifecycle.service';
import { GovernanceEvidenceLifecycleController } from './governance-evidence-lifecycle.controller';
import { GovernanceTraceGraphService } from './governance-trace-graph.service';
import { GovernanceTraceGraphController } from './governance-trace-graph.controller';
import { GovernanceReviewWorkspaceService } from './governance-review-workspace.service';
import { GovernanceReviewWorkspaceController } from './governance-review-workspace.controller';
import { GovernanceDecisionExecutionService } from './governance-decision-execution.service';
import { GovernanceDecisionExecutionController } from './governance-decision-execution.controller';
import { DeploymentReadinessService } from './deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from './governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from './release-candidate-hardening.service';
import { SystemOperationsController } from './system-operations.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { ObservabilityModule } from '../common/observability/observability.module';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    ClinicalModule,
    InteroperabilityModule,
    AiModule,
    NotificationsModule,
    ObservabilityModule,
  ],
  controllers: [
    GovernanceReviewController,
    GovernanceDecisionIntegrityController,
    GovernanceApprovalLedgerController,
    GovernanceEvidenceRevalidationController,
    GovernanceIncidentResponseController,
    GovernanceRiskIntelligenceController,
    GovernanceEarlyWarningController,
    GovernanceCapaController,
    GovernanceCapaEffectivenessController,
    GovernanceImprovementController,
    GovernanceAssuranceController,
    GovernanceEvidenceLifecycleController,
    GovernanceTraceGraphController,
    GovernanceReviewWorkspaceController,
    GovernanceDecisionExecutionController,
    SystemOperationsController,
  ],
  providers: [
    GovernanceReviewService,
    GovernanceDecisionIntegrityService,
    GovernanceApprovalLedgerService,
    GovernanceEvidenceRevalidationService,
    GovernanceIncidentResponseService,
    GovernanceRiskIntelligenceService,
    GovernanceEarlyWarningService,
    GovernanceCapaService,
    GovernanceCapaEffectivenessService,
    GovernanceImprovementService,
    GovernanceAssuranceService,
    GovernanceEvidenceLifecycleService,
    GovernanceTraceGraphService,
    GovernanceReviewWorkspaceService,
    GovernanceDecisionExecutionService,
    EnvironmentSafetyService,
    DeploymentReadinessService,
    GovernanceDisasterRecoveryService,
    ReleaseCandidateHardeningService,
  ],
  exports: [
    GovernanceReviewService,
    GovernanceDecisionIntegrityService,
    GovernanceApprovalLedgerService,
    GovernanceEvidenceRevalidationService,
    GovernanceIncidentResponseService,
    GovernanceRiskIntelligenceService,
    GovernanceEarlyWarningService,
    GovernanceCapaService,
    GovernanceCapaEffectivenessService,
    GovernanceImprovementService,
    GovernanceAssuranceService,
    GovernanceEvidenceLifecycleService,
    GovernanceTraceGraphService,
    GovernanceReviewWorkspaceService,
    GovernanceDecisionExecutionService,
    DeploymentReadinessService,
    GovernanceDisasterRecoveryService,
    ReleaseCandidateHardeningService,
  ],
})
export class GovernanceReviewModule {}


