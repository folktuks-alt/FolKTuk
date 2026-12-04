import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ReviewerAdministratorChangeQueryDto {
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'EXPIRED', 'CANCELLED'])
  status: 'PENDING' | 'APPROVED' | 'EXPIRED' | 'CANCELLED' = 'PENDING';

  @IsOptional()
  @IsIn(['GRANT', 'REVOKE'])
  action?: 'GRANT' | 'REVOKE';

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? 50 : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;

  @IsOptional()
  @IsString()
  cursor?: string;
}
