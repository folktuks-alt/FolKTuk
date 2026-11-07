import { IsBoolean } from 'class-validator';

export class MarketingConsentDto {
  @IsBoolean()
  granted!: boolean;
}
