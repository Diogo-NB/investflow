import { EAppErrorCode } from '@investflow/shared-domain';
import type { ValidationError } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsOptional, IsString, ValidateNested } from 'class-validator';
import {
  createRequestValidationPipe,
  requestValidationException,
} from '../request-validation.pipe';

function validationError(
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError {
  return { property, constraints, children };
}

describe('requestValidationException', () => {
  it('lists every invalid field by its dotted path in the error envelope', () => {
    const exception = requestValidationException([
      validationError('principal', { isDecimal: 'principal must be decimal' }),
      validationError('remunerationTerms', undefined, [
        validationError('rate', {
          isDefined: 'rate should not be null',
          isDecimal: 'rate must be decimal',
        }),
      ]),
    ]);

    expect(exception.getStatus()).toBe(400);
    expect(exception.getResponse()).toEqual({
      statusCode: 400,
      code: EAppErrorCode.REQUEST_INVALID,
      message: 'Dados inválidos. Revise os campos.',
      details: {
        fields: [
          { field: 'principal', constraints: ['isDecimal'] },
          {
            field: 'remunerationTerms.rate',
            constraints: ['isDefined', 'isDecimal'],
          },
        ],
      },
    });
  });
});

class TestInvestmentRequest {
  @IsString()
  principal!: string;
}

class TestRequest {
  @IsOptional()
  @ValidateNested()
  @Type(() => TestInvestmentRequest)
  investment?: TestInvestmentRequest;
}

describe('createRequestValidationPipe', () => {
  const validate = (value: unknown, type: 'body' | 'query') =>
    createRequestValidationPipe().transform(value, {
      type,
      metatype: TestRequest,
    });

  it('refuses unknown fields, naming each one', async () => {
    await expect(
      validate({ investment: { principal: '1', curveId: null } }, 'body'),
    ).rejects.toMatchObject({
      response: {
        code: EAppErrorCode.REQUEST_INVALID,
        details: {
          fields: [
            {
              field: 'investment.curveId',
              constraints: ['whitelistValidation'],
            },
          ],
        },
      },
    });
    await expect(validate({ curveId: 'x' }, 'query')).rejects.toMatchObject({
      response: { details: { fields: [{ field: 'curveId' }] } },
    });
  });

  it('accepts a request with only known fields', async () => {
    await expect(
      validate({ investment: { principal: '1' } }, 'body'),
    ).resolves.toEqual({ investment: { principal: '1' } });
  });
});
