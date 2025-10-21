import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

export const UserId = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest();
  const user = req?.user;
  const id = user?.id ?? user?.sub; // soporta { id } o { sub }
  if (!id) {
    throw new UnauthorizedException('Missing user id in JWT (expected claim "id" or "sub")');
  }
  return String(id);
});
