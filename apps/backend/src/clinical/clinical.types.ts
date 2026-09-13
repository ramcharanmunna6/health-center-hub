export interface MedicationSafetyAlert {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  recommendation: string;
  affectedMedication?: string;
  metadata?: Record<string, any>;
}

export interface DuplicateTestAlert {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  category: string;
  firstTestDate: Date;
  secondTestDate: Date;
  details: string;
  recommendation: string;
}

export interface ClinicalSafetySummary {
  patientId: string;
  medicationAlerts: MedicationSafetyAlert[];
  duplicateTestAlerts: DuplicateTestAlert[];
  checkedAt: Date;
}
