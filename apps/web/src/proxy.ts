import { NextRequest, NextResponse } from 'next/server';

/** Redirige vers la connexion toute page protégée sans cookie de session. */
export function proxy(req: NextRequest) {
  const publique = req.nextUrl.pathname.startsWith('/login');
  if (!publique && !req.cookies.get('token')) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|favicon.ico|api/health).*)'] };
