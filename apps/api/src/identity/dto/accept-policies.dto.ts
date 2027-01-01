import { IsBoolean } from 'class-validator';

export class AcceptPoliciesDto {
  @IsBoolean()
  termsAccepted!: boolean;

  @IsBoolean()
  privacyAccepted!: boolean;
}
