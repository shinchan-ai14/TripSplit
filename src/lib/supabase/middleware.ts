import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { safeRedirectPath } from '@/lib/utils';

/** Refreshes the Supabase auth session cookie on every request and protects signed-in pages. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options });
          response = NextResponse.next({ request: { headers: request.headers } });
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options });
          response = NextResponse.next({ request: { headers: request.headers } });
          response.cookies.set({ name, value: '', ...options });
        },
      },
    }
  );

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  // /join is protected too, so an invite link survives the trip to the login page.
  const isProtectedRoute = path.startsWith('/dashboard') || path.startsWith('/trips') || path.startsWith('/join');
  const isAuthRoute = path.startsWith('/login') || path.startsWith('/signup');

  if (isProtectedRoute && !data.user) {
    const redirectUrl = new URL('/login', request.url);
    redirectUrl.searchParams.set('next', `${path}${request.nextUrl.search}`);
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthRoute && data.user) {
    return NextResponse.redirect(new URL(safeRedirectPath(request.nextUrl.searchParams.get('next')), request.url));
  }

  return response;
}
