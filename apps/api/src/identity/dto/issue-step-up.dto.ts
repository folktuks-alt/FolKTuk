import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { STEP_UP_ACTIONS } from '../step-up.service';

export class IssueStepUpDto {
  @IsIn(STEP_UP_ACTIONS)
  action!: (typeof STEP_UP_ACTIONS)[number];

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;
}
