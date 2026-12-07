import { IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CreateProductDto {
  @IsString() @MinLength(1) sku: string;
  @IsString() @MinLength(2) name: string;
  @IsString() brand: string;
  @IsString() category: string;
  @IsOptional() @IsString() unit?: string;
  @IsInt() @Min(0) currentStock: number;
  @IsInt() @Min(0) minStock: number;
  @IsNumber() @Min(0) price: number;
  @IsOptional() @IsNumber() @Min(0) cost?: number;
  @IsOptional() @IsInt() @Min(1) leadTimeDays?: number;
}

export class CountDto { @IsInt() @Min(0) currentStock: number; }
export class ReplenishDto { @IsOptional() @IsInt() @Min(1) quantity?: number; }
