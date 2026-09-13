import { IsString, IsNotEmpty } from 'class-validator';

export class UpdateQueueStatusDto {
  @IsString()
  @IsNotEmpty()
  status: string; // WAITING | CALLED | IN_SERVICE | COMPLETED | SKIPPED | CANCELLED
}
