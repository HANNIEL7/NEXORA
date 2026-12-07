import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString() @MinLength(2) name: string;
  @IsEmail() email: string;
  @IsString() @MinLength(2) businessName: string;
  @IsOptional() @IsString() segment?: string;
  @IsString() @MinLength(8, { message: 'A senha precisa ter no mínimo 8 caracteres' }) password: string;
}
export class LoginDto {
  @IsEmail() email: string;
  @IsString() password: string;
}
export class OnboardingDto {
  @IsIn(['pdv', 'planilha', 'demo']) dataSource: string;
}
