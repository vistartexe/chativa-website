import { userSession as session } from '../../../../lib/user-config';
import { fail } from '../../../../lib/api-user';
import { checkGatewayHealth } from '../../../../lib/gateway';

export async function GET() {
  const sb = await session();
  if (!sb) return fail('Sign in and connect Supabase in Settings.', 401);
  return Response.json(await checkGatewayHealth(sb.gateway));
}
