import { IsString, IsNotEmpty } from 'class-validator';

export class UpdateQueuePriorityDto {
  @IsString()
  @IsNotEmpty()
  priority: string; // NORMAL | PRIORITY | EMERGENCY
}
