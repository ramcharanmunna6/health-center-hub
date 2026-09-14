import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsObject } from 'class-validator';
import { BadRequestException } from '@nestjs/common';

const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB payload size limit

export class FhirValidateDto {
  @ApiProperty({
    description: 'FHIR R4 resource object to validate',
    example: { resourceType: 'Patient', id: 'pat-101', name: [{ text: 'Jane Doe' }] },
  })
  @IsNotEmpty({ message: 'Payload object is required.' })
  @IsObject({ message: 'Payload must be a valid JSON object.' })
  payload: any;

  /**
   * Helper to validate payload size bounds
   */
  static validatePayloadSize(payload: any): void {
    if (!payload) return;
    try {
      const jsonStr = JSON.stringify(payload);
      if (jsonStr.length > MAX_PAYLOAD_BYTES) {
        throw new BadRequestException({
          code: 'PAYLOAD_TOO_LARGE',
          message: `FHIR payload size exceeds maximum allowed limit of ${MAX_PAYLOAD_BYTES / 1024} KB.`,
        });
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Malformed payload: cannot serialize JSON.');
    }
  }
}
