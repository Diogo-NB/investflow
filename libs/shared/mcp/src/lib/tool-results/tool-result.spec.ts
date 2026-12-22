import { ApiError } from '../api-client/api.error';
import { toolResult } from './tool-result';

describe('toolResult', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const failWith = async (status: number, body: unknown) => {
    const error = await ApiError.from(Response.json(body, { status }));
    const result = await toolResult(() => Promise.reject(error));
    const [content] = result.content;
    return {
      isError: result.isError,
      answer: content.type === 'text' ? JSON.parse(content.text) : null,
    };
  };

  it('passes an expected API error through', async () => {
    const body = {
      statusCode: 404,
      code: 'OFFER_NOT_FOUND',
      message: 'Oferta não encontrada.',
      details: { field: 'offerId' },
    };

    expect(await failWith(404, body)).toEqual({
      isError: true,
      answer: {
        code: body.code,
        message: body.message,
        details: body.details,
      },
    });
  });

  it.each([
    ['a server failure', 500, { code: 'X', message: 'internal' }],
    ['an unknown body', 401, { message: 'Unauthorized' }],
  ])('hides the cause of %s', async (_case, status, body) => {
    const { isError, answer } = await failWith(status, body);

    expect(isError).toBe(true);
    expect(answer.code).toBe('INVESTFLOW_UNAVAILABLE');
  });

  it('hides the message of an unexpected error', async () => {
    const result = await toolResult(() =>
      Promise.reject(new Error('connect ECONNREFUSED 10.0.0.1')),
    );

    expect(JSON.stringify(result)).not.toContain('10.0.0.1');
  });
});
