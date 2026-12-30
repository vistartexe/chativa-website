import { session, fail } from '../../../../lib/api-user';
import { checkGatewayHealth } from '../../../../lib/gateway';

export async function GET() {
  if (!await session()) return fail('Sign in again.', 401);
  return Response.json(await checkGatewayHealth());
}
