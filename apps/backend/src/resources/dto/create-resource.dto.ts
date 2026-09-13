import { IsString, IsNotEmpty, IsOptional, IsInt, Min } from 'class-validator';

export class CreateResourceDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  type?: string = 'BED'; // BED | ROOM | EQUIPMENT | SERVICE | OTHER

  @IsOptional()
  @IsString()
  status?: string = 'AVAILABLE'; // AVAILABLE | OCCUPIED | MAINTENANCE | UNAVAILABLE | RESERVED

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(0)
  availableCount?: number = 1;

  @IsOptional()
  @IsString()
  description?: string;
}
