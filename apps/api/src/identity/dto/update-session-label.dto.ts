import { IsString, MaxLength } from 'class-validator';

export class UpdateSessionLabelDto {
  @IsString()
  @MaxLength(80)
  label!: string;
}
