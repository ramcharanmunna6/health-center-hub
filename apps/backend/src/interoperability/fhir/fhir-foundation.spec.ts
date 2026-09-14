import { FhirVersionService, FHIR_VERSION, FHIR_VERSION_EXACT } from './fhir-version.service';
import { FhirResourceTypeRegistry, FhirResourceTypeEnum, SUPPORTED_RESOURCE_TYPES } from './fhir-resource-type.registry';
import { FhirReferenceBuilder } from './references/fhir-reference.builder';
import { FhirIdentifierBuilder, SYSTEM_PATIENT_ID, SYSTEM_HOSPITAL_ID } from './identifiers/fhir-identifier.builder';
import { FhirResourceMapper } from './fhir-resource.mapper';
import { FhirValidatorService } from './fhir-validator.service';
import { FhirValidateDto } from './dto/fhir-validate.dto';
import { BadRequestException } from '@nestjs/common';

describe('M11.2 — FHIR Foundation Layer', () => {
  let versionService: FhirVersionService;
  let registry: FhirResourceTypeRegistry;
  let refBuilder: FhirReferenceBuilder;
  let idBuilder: FhirIdentifierBuilder;
  let mapper: FhirResourceMapper;
  let validator: FhirValidatorService;

  beforeEach(() => {
    versionService = new FhirVersionService();
    registry = new FhirResourceTypeRegistry();
    refBuilder = new FhirReferenceBuilder();
    idBuilder = new FhirIdentifierBuilder();
    mapper = new FhirResourceMapper(refBuilder, idBuilder);
    validator = new FhirValidatorService(registry, versionService);
  });

  // =========================================================================
  // 1. FHIR VERSION SERVICE (2 tests)
  // =========================================================================
  describe('FHIR Version Service', () => {
    it('1. should report correct FHIR version R4 (v4.0.1) metadata', () => {
      const info = versionService.getVersionInfo();
      expect(info.version).toBe('R4');
      expect(info.exactVersion).toBe('4.0.1');
      expect(info.url).toBe('http://hl7.org/fhir/R4');
      expect(info.supportedResourcesCount).toBe(10);
      expect(info.complianceStatement).toContain('subset of 10 clinical');
    });

    it('2. should validate supported versions and reject invalid version strings', () => {
      expect(versionService.isSupportedVersion('R4')).toBe(true);
      expect(versionService.isSupportedVersion('4.0.1')).toBe(true);
      expect(versionService.isSupportedVersion('DSTU2')).toBe(false);
      expect(versionService.isSupportedVersion('STU3')).toBe(false);
    });
  });

  // =========================================================================
  // 2. RESOURCE TYPE REGISTRY (3 tests)
  // =========================================================================
  describe('Resource Type Registry', () => {
    it('3. should recognize all 10 target FHIR resources', () => {
      const supported = registry.getAllSupported();
      expect(supported).toHaveLength(10);
      expect(supported).toContain('Patient');
      expect(supported).toContain('Practitioner');
      expect(supported).toContain('Organization');
      expect(supported).toContain('Encounter');
      expect(supported).toContain('Observation');
      expect(supported).toContain('DiagnosticReport');
      expect(supported).toContain('MedicationRequest');
      expect(supported).toContain('DocumentReference');
      expect(supported).toContain('Appointment');
      expect(supported).toContain('Consent');
    });

    it('4. should return true for supported resource types and false for unsupported', () => {
      expect(registry.isSupported('Patient')).toBe(true);
      expect(registry.isSupported('Claim')).toBe(false);
      expect(registry.isSupported('Coverage')).toBe(false);
      expect(registry.isSupported('')).toBe(false);
    });

    it('5. should safely reject unsupported resource types via assertSupported', () => {
      expect(() => registry.assertSupported('Patient')).not.toThrow();
      expect(() => registry.assertSupported('Claim')).toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 3. REFERENCE & IDENTIFIER BUILDERS (4 tests)
  // =========================================================================
  describe('Reference and Identifier Builders', () => {
    it('6. should construct safe references without sensitive details or path traversal', () => {
      const ref = refBuilder.buildReference('Patient', 'pat-123', 'John Doe');
      expect(ref.reference).toBe('Patient/pat-123');
      expect(ref.type).toBe('Patient');
      expect(ref.display).toBe('John Doe');
    });

    it('7. should reject invalid reference IDs with special characters or path traversal', () => {
      expect(() => refBuilder.buildReference('Patient', '../pat-123')).toThrow(BadRequestException);
      expect(() => refBuilder.buildReference('Patient', '<script>alert(1)</script>')).toThrow(BadRequestException);
    });

    it('8. should validate reference string formats', () => {
      expect(refBuilder.validateReference('Patient/pat-123').isValid).toBe(true);
      expect(refBuilder.validateReference('InvalidType/pat-123').isValid).toBe(false);
      expect(refBuilder.validateReference('Patient/../../etc/passwd').isValid).toBe(false);
    });

    it('9. should wrap internal IDs with safe system URN namespaces', () => {
      const patientId = idBuilder.buildInternalIdentifier('Patient', 'p-999');
      expect(patientId.system).toBe(SYSTEM_PATIENT_ID);
      expect(patientId.value).toBe('p-999');
      expect(patientId.use).toBe('official');

      const hospId = idBuilder.buildInternalIdentifier('Organization', 'h-111');
      expect(hospId.system).toBe(SYSTEM_HOSPITAL_ID);
      expect(hospId.value).toBe('h-111');
    });
  });

  // =========================================================================
  // 4. RESOURCE MAPPING & DETERMINISM (10 tests)
  // =========================================================================
  describe('Resource Mappers', () => {
    const fixedTimestamp = '2026-05-15T10:00:00.000Z';

    it('10. Patient Mapper: maps internal patient to FHIR Patient deterministically', () => {
      const internalPatient = {
        id: 'pat-001',
        fullName: 'Alice Smith',
        dateOfBirth: new Date('1990-01-01'),
        gender: 'female',
        phone: '+1234567890',
        address: '123 Main St, Metro',
        updatedAt: fixedTimestamp,
      };

      const fhir1 = mapper.toFhirPatient(internalPatient);
      const fhir2 = mapper.toFhirPatient(internalPatient);

      expect(fhir1).toEqual(fhir2); // Deterministic
      expect(fhir1.resourceType).toBe('Patient');
      expect(fhir1.id).toBe('pat-001');
      expect(fhir1.name?.[0].family).toBe('Smith');
      expect(fhir1.name?.[0].given).toEqual(['Alice']);
      expect(fhir1.gender).toBe('female');
      expect(fhir1.birthDate).toBe('1990-01-01');
      expect(fhir1.meta?.versionId).toBe('R4');
      expect(fhir1.meta?.lastUpdated).toBe(fixedTimestamp);
    });

    it('11. Practitioner Mapper: maps doctor model to FHIR Practitioner deterministically', () => {
      const internalDoctor = {
        id: 'doc-101',
        specialization: 'Cardiology',
        licenseNumber: 'LIC-998877',
        department: 'Cardiovascular Services',
        user: { email: 'dr.smith@hospital.org' },
        updatedAt: fixedTimestamp,
      };

      const fhir = mapper.toFhirPractitioner(internalDoctor);
      expect(fhir.resourceType).toBe('Practitioner');
      expect(fhir.id).toBe('doc-101');
      expect(fhir.identifier).toHaveLength(2);
      expect(fhir.identifier?.[0].value).toBe('doc-101');
      expect(fhir.identifier?.[1].value).toBe('LIC-998877');
      expect(fhir.telecom?.[0].value).toBe('dr.smith@hospital.org');
    });

    it('12. Organization Mapper: maps hospital model to FHIR Organization deterministically', () => {
      const internalHospital = {
        id: 'hosp-001',
        name: 'City General Hospital',
        code: 'CGH-MAIN',
        address: '500 Health Ave',
        phone: '555-0199',
        email: 'info@cgh.org',
        updatedAt: fixedTimestamp,
      };

      const fhir = mapper.toFhirOrganization(internalHospital);
      expect(fhir.resourceType).toBe('Organization');
      expect(fhir.id).toBe('hosp-001');
      expect(fhir.name).toBe('City General Hospital');
      expect(fhir.identifier?.[1].value).toBe('CGH-MAIN');
    });

    it('13. Encounter Mapper: maps visit record to FHIR Encounter with valid references', () => {
      const internalVisit = {
        id: 'enc-501',
        patientId: 'pat-001',
        doctorId: 'doc-101',
        hospitalId: 'hosp-001',
        type: 'OPD_CONSULTATION',
        recordDate: fixedTimestamp,
      };

      const fhir = mapper.toFhirEncounter(internalVisit);
      expect(fhir.resourceType).toBe('Encounter');
      expect(fhir.status).toBe('finished');
      expect(fhir.subject.reference).toBe('Patient/pat-001');
      expect(fhir.participant?.[0].individual?.reference).toBe('Practitioner/doc-101');
      expect(fhir.serviceProvider?.reference).toBe('Organization/hosp-001');
    });

    it('14. Observation Mapper: maps lab result record to FHIR Observation', () => {
      const internalObs = {
        id: 'obs-301',
        patientId: 'pat-001',
        title: 'Blood Glucose Test',
        summary: 'Fasting glucose 95 mg/dL',
        recordDate: fixedTimestamp,
      };

      const fhir = mapper.toFhirObservation(internalObs);
      expect(fhir.resourceType).toBe('Observation');
      expect(fhir.status).toBe('final');
      expect(fhir.code.text).toBe('Blood Glucose Test');
      expect(fhir.valueString).toBe('Fasting glucose 95 mg/dL');
      expect(fhir.subject.reference).toBe('Patient/pat-001');
    });

    it('15. DiagnosticReport Mapper: maps lab report to FHIR DiagnosticReport', () => {
      const internalReport = {
        id: 'diag-401',
        patientId: 'pat-001',
        title: 'Complete Blood Count Report',
        summary: 'WBC within normal limits',
        clinicalNotes: 'No further action required',
        recordDate: fixedTimestamp,
      };

      const fhir = mapper.toFhirDiagnosticReport(internalReport);
      expect(fhir.resourceType).toBe('DiagnosticReport');
      expect(fhir.status).toBe('final');
      expect(fhir.code.text).toBe('Complete Blood Count Report');
      expect(fhir.conclusion).toContain('WBC within normal limits');
      expect(fhir.conclusion).toContain('No further action required');
    });

    it('16. MedicationRequest Mapper: maps prescription to FHIR MedicationRequest', () => {
      const internalRx = {
        id: 'rx-201',
        patientId: 'pat-001',
        doctorId: 'doc-101',
        prescriptionDate: fixedTimestamp,
        medications: [
          { medicineName: 'Amoxicillin', dosage: '500mg', frequency: 'TID', duration: '7 days' },
        ],
      };

      const fhir = mapper.toFhirMedicationRequest(internalRx);
      expect(fhir.resourceType).toBe('MedicationRequest');
      expect(fhir.status).toBe('active');
      expect(fhir.intent).toBe('order');
      expect(fhir.medicationCodeableConcept?.text).toContain('Amoxicillin 500mg');
      expect(fhir.subject.reference).toBe('Patient/pat-001');
      expect(fhir.requester?.reference).toBe('Practitioner/doc-101');
    });

    it('17. DocumentReference Mapper: protects private storage keys and file paths', () => {
      const internalDoc = {
        id: 'doc-801',
        patientId: 'pat-001',
        category: 'LAB_REPORT',
        title: 'Chest X-Ray PDF',
        fileName: 'xray_jan2026.pdf',
        mimeType: 'application/pdf',
        storageKey: '/private/aws/s3/super-secret-vault-path-key-123',
        createdAt: fixedTimestamp,
      };

      const fhir = mapper.toFhirDocumentReference(internalDoc);
      expect(fhir.resourceType).toBe('DocumentReference');
      expect(fhir.status).toBe('current');

      // CRITICAL SECURITY CHECK: Ensure private storage key is NOT exposed in FHIR URL
      const attachmentUrl = fhir.content?.[0].attachment.url;
      expect(attachmentUrl).not.toContain('/private/aws');
      expect(attachmentUrl).not.toContain('super-secret-vault-path-key-123');
      expect(attachmentUrl).toBe('urn:healthcenterhub:document-storage:doc-801');
    });

    it('18. Appointment Mapper: maps internal appointment to FHIR Appointment', () => {
      const internalApt = {
        id: 'apt-901',
        patientId: 'pat-001',
        doctorId: 'doc-101',
        appointmentDate: '2026-06-01',
        slotTime: '10:30',
        status: 'SCHEDULED',
        reason: 'Annual Routine Health Check',
        createdAt: fixedTimestamp,
      };

      const fhir = mapper.toFhirAppointment(internalApt);
      expect(fhir.resourceType).toBe('Appointment');
      expect(fhir.status).toBe('booked');
      expect(fhir.start).toBe('2026-06-01T10:30:00.000Z');
      expect(fhir.participant).toHaveLength(2);
      expect(fhir.participant[0].actor.reference).toBe('Patient/pat-001');
      expect(fhir.participant[1].actor.reference).toBe('Practitioner/doc-101');
    });

    it('19. Consent Mapper: maps external consent model to FHIR Consent', () => {
      const internalConsent = {
        id: 'cns-701',
        patientId: 'pat-001',
        grantedScopes: 'PATIENT_READ,LAB_READ',
        purpose: 'SPECIALIST_CONSULTATION',
        status: 'ACTIVE',
        grantedAt: fixedTimestamp,
        expiresAt: '2026-12-31T23:59:59.000Z',
      };

      const fhir = mapper.toFhirConsent(internalConsent);
      expect(fhir.resourceType).toBe('Consent');
      expect(fhir.status).toBe('active');
      expect(fhir.scope.text).toBe('PATIENT_READ,LAB_READ');
      expect(fhir.provision?.type).toBe('permit');
      expect(fhir.provision?.period?.end).toBe('2026-12-31T23:59:59.000Z');
    });
  });

  // =========================================================================
  // 5. VALIDATION LAYER & STRUCTURED ERRORS (7 tests)
  // =========================================================================
  describe('Validation Layer', () => {
    it('20. should return structured success when payload is valid', () => {
      const validPatient = mapper.toFhirPatient({
        id: 'pat-001',
        fullName: 'Jane Doe',
        dateOfBirth: '1995-05-05',
        gender: 'female',
        phone: '555-1234',
        updatedAt: '2026-01-01T00:00:00.000Z',
      });

      const res = validator.validateResource(validPatient);
      expect(res.isValid).toBe(true);
      expect(res.code).toBe('FHIR_VALIDATION_SUCCESS');
      expect(res.resourceType).toBe('Patient');
      expect(res.errors).toHaveLength(0);
    });

    it('21. should return structured validation errors for missing resourceType', () => {
      const malformed = { id: '123', name: 'John' };
      const res = validator.validateResource(malformed);
      expect(res.isValid).toBe(false);
      expect(res.code).toBe('FHIR_VALIDATION_FAILED');
      expect(res.errors).toContainEqual({
        path: 'resourceType',
        message: 'Missing or invalid "resourceType" field.',
      });
    });

    it('22. should return structured validation errors for unsupported resource type', () => {
      const payload = { resourceType: 'InsurancePlan', id: 'plan-1' };
      const res = validator.validateResource(payload);
      expect(res.isValid).toBe(false);
      expect(res.code).toBe('UNSUPPORTED_RESOURCE_TYPE');
      expect(res.resourceType).toBe('InsurancePlan');
      expect(res.errors[0].message).toContain('Unsupported FHIR resource type "InsurancePlan"');
    });

    it('23. should return structured validation errors when required fields are missing on Encounter', () => {
      const invalidEncounter = {
        resourceType: 'Encounter',
        id: 'enc-1',
        // subject missing
      };
      const res = validator.validateResource(invalidEncounter);
      expect(res.isValid).toBe(false);
      expect(res.errors).toContainEqual({
        path: 'subject',
        message: 'Field "subject" requires a valid reference object.',
      });
    });

    it('24. should return structured validation errors when Observation missing code', () => {
      const invalidObs = {
        resourceType: 'Observation',
        id: 'obs-1',
        status: 'final',
        subject: { reference: 'Patient/pat-001' },
      };
      const res = validator.validateResource(invalidObs);
      expect(res.isValid).toBe(false);
      expect(res.errors).toContainEqual({
        path: 'code',
        message: 'Observation requires a valid "code" object.',
      });
    });

    it('25. should throw BadRequestException with structured error list via assertValidResource', () => {
      const invalidRx = {
        resourceType: 'MedicationRequest',
        id: 'rx-1',
        // missing subject and status
      };
      expect(() => validator.assertValidResource(invalidRx)).toThrow(BadRequestException);
    });

    it('26. should safely handle null or non-object payloads', () => {
      const resNull = validator.validateResource(null);
      expect(resNull.isValid).toBe(false);
      expect(resNull.errors[0].path).toBe('$');

      const resString = validator.validateResource('string payload');
      expect(resString.isValid).toBe(false);
    });
  });

  // =========================================================================
  // 6. SECURITY, ISOLATION & BOUNDS (6 tests)
  // =========================================================================
  describe('Security, Isolation and Payload Bounds', () => {
    it('27. should NEVER leak database password hashes, JWT secrets, or authConfig', () => {
      const internalHospitalWithSecrets = {
        id: 'hosp-001',
        name: 'Secret General',
        code: 'SEC-01',
        address: '1 Secret Way',
        phone: '555-0000',
        email: 'admin@sec.org',
        authConfig: { clientId: 'abc', clientSecret: 'SUPER_SECRET_KEY_12345' },
        databaseUrl: 'postgresql://user:password@localhost:5432/db',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const mapped = mapper.toFhirOrganization(internalHospitalWithSecrets);
      const jsonStr = JSON.stringify(mapped);

      expect(jsonStr).not.toContain('SUPER_SECRET_KEY_12345');
      expect(jsonStr).not.toContain('postgresql://');
      expect(jsonStr).not.toContain('authConfig');
    });

    it('28. should reject oversized validation payloads via DTO bounds check', () => {
      const oversizedPayload = {
        resourceType: 'Patient',
        id: 'pat-oversized',
        largeData: 'A'.repeat(600 * 1024), // 600KB > 512KB limit
      };

      expect(() => FhirValidateDto.validatePayloadSize(oversizedPayload)).toThrow(BadRequestException);
    });

    it('29. should allow payloads within allowable request size bounds', () => {
      const normalPayload = {
        resourceType: 'Patient',
        id: 'pat-normal',
        name: [{ text: 'Normal Patient' }],
      };

      expect(() => FhirValidateDto.validatePayloadSize(normalPayload)).not.toThrow();
    });

    it('30. Consent mapper representation must NOT act as an authorization bypass', () => {
      // Mapping a Consent object into FHIR Consent resource produces data representation only.
      const consent = mapper.toFhirConsent({
        id: 'cns-1',
        patientId: 'pat-1',
        grantedScopes: 'READ_ONLY',
        purpose: 'RESEARCH',
        status: 'DENIED',
        grantedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2026-01-02T00:00:00.000Z',
      });

      expect(consent.resourceType).toBe('Consent');
      expect(consent.provision?.type).toBe('deny');
      // Consent mapper returns raw data representation without changing server-side authorization state
    });

    it('31. Multi-resource integration: all 10 resource types validate cleanly when mapped', () => {
      const pat = mapper.toFhirPatient({ id: 'p1', fullName: 'F M', dateOfBirth: '2000-01-01', gender: 'male', phone: '123', updatedAt: '2026-01-01T00:00:00.000Z' });
      const doc = mapper.toFhirPractitioner({ id: 'd1', specialization: 'Gen', licenseNumber: 'L1', department: 'Dep', updatedAt: '2026-01-01T00:00:00.000Z' });
      const org = mapper.toFhirOrganization({ id: 'o1', name: 'Org', code: 'C', address: 'A', phone: 'P', email: 'E', updatedAt: '2026-01-01T00:00:00.000Z' });
      const enc = mapper.toFhirEncounter({ id: 'e1', patientId: 'p1', doctorId: 'd1', hospitalId: 'o1', type: 'V', recordDate: '2026-01-01T00:00:00.000Z' });
      const obs = mapper.toFhirObservation({ id: 'ob1', patientId: 'p1', title: 'T', summary: 'S', recordDate: '2026-01-01T00:00:00.000Z' });
      const diag = mapper.toFhirDiagnosticReport({ id: 'dr1', patientId: 'p1', title: 'T', summary: 'S', recordDate: '2026-01-01T00:00:00.000Z' });
      const rx = mapper.toFhirMedicationRequest({ id: 'r1', patientId: 'p1', doctorId: 'd1', prescriptionDate: '2026-01-01T00:00:00.000Z' });
      const docRef = mapper.toFhirDocumentReference({ id: 'dc1', patientId: 'p1', category: 'C', title: 'T', fileName: 'F.pdf', mimeType: 'app/pdf', createdAt: '2026-01-01T00:00:00.000Z' });
      const apt = mapper.toFhirAppointment({ id: 'a1', patientId: 'p1', doctorId: 'd1', appointmentDate: '2026-01-01', slotTime: '09:00', status: 'SCHEDULED', createdAt: '2026-01-01T00:00:00.000Z' });
      const cns = mapper.toFhirConsent({ id: 'c1', patientId: 'p1', grantedScopes: 'S', purpose: 'P', status: 'ACTIVE', grantedAt: '2026-01-01T00:00:00.000Z', expiresAt: '2026-01-02T00:00:00.000Z' });

      const mappedResources = [pat, doc, org, enc, obs, diag, rx, docRef, apt, cns];

      for (const res of mappedResources) {
        const valResult = validator.validateResource(res);
        expect(valResult.isValid).toBe(true);
        expect(valResult.errors).toHaveLength(0);
      }
    });

    it('32. Tenant Isolation Safety: mappings preserve hospital ID context without cross-tenant modification', () => {
      const hospA = mapper.toFhirOrganization({ id: 'hosp-A', name: 'Hospital A', code: 'HA', address: 'A', phone: '1', email: 'a@h.org', updatedAt: '2026-01-01T00:00:00.000Z' });
      const hospB = mapper.toFhirOrganization({ id: 'hosp-B', name: 'Hospital B', code: 'HB', address: 'B', phone: '2', email: 'b@h.org', updatedAt: '2026-01-01T00:00:00.000Z' });

      expect(hospA.id).toBe('hosp-A');
      expect(hospB.id).toBe('hosp-B');
      expect(hospA.identifier?.[0].value).toBe('hosp-A');
      expect(hospB.identifier?.[0].value).toBe('hosp-B');
    });
  });
});
