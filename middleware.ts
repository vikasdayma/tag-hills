// import { NextRequest, NextResponse } from 'next/server';
// import { getSessionFromRequest } from '@/lib/auth/session';

// const PUBLIC_PATHS = ['/', '/login', '/api/auth/login'];

// function isPublic(pathname: string): boolean {
//   if (pathname === '/' || pathname === '/login' || pathname === '/api/auth/login') return true;
//   return PUBLIC_PATHS.some(p => p !== '/' && (pathname === p || pathname.startsWith(p + '/')));
// }

// function isAdminPath(pathname: string): boolean {
//   return pathname.startsWith('/admin') || pathname.startsWith('/api/admin');
// }

// export async function middleware(req: NextRequest) {
//   const { pathname } = req.nextUrl;

//   // Allow static assets and Next.js internals
//   if (
//     pathname.startsWith('/_next') ||
//     pathname.startsWith('/favicon') ||
//     /\.(ico|png|jpg|jpeg|svg|css|js|woff|woff2|ttf|eot|webp|map)$/i.test(pathname)
//   ) {
//     return NextResponse.next();
//   }

//   const session = await getSessionFromRequest(req);

//   // If already authenticated and visiting / or /login, redirect to console
//   if (session && (pathname === '/' || pathname === '/login')) {
//     if (session.systemRole === 'ADMIN') {
//       return NextResponse.redirect(new URL('/admin/dashboard', req.url));
//     } else {
//       return NextResponse.redirect(new URL('/workspaces', req.url));
//     }
//   }

//   // Always allow public paths for unauthenticated users
//   if (isPublic(pathname)) {
//     return NextResponse.next();
//   }

//   // Not authenticated => redirect to /login (for pages) or 401 (for API)
//   if (!session) {
//     if (pathname.startsWith('/api/')) {
//       return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
//     }
//     const loginUrl = new URL('/login', req.url);
//     loginUrl.searchParams.set('redirect', pathname);
//     return NextResponse.redirect(loginUrl);
//   }

//   // Admin paths require ADMIN role
//   if (isAdminPath(pathname) && session.systemRole !== 'ADMIN') {
//     if (pathname.startsWith('/api/')) {
//       return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
//     }
//     return NextResponse.redirect(new URL('/', req.url));
//   }

//   // Inject session info into request headers for downstream use
//   const requestHeaders = new Headers(req.headers);
//   requestHeaders.set('x-user-id', session.sub);
//   requestHeaders.set('x-user-role', session.systemRole);
//   requestHeaders.set('x-username', session.username);

//   return NextResponse.next({ request: { headers: requestHeaders } });
// }

// export const config = {
//   matcher: [
//     '/((?!_next/static|_next/image|favicon.ico).*)',
//   ],
// };


import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth/session';

const PUBLIC_PATHS = ['/', '/login', '/api/auth/login'];

function isPublic(pathname: string): boolean {
  if (pathname === '/' || pathname === '/login' || pathname === '/api/auth/login') return true;
  return PUBLIC_PATHS.some(p => p !== '/' && (pathname === p || pathname.startsWith(p + '/')));
}

function isAdminPath(pathname: string): boolean {
  return pathname.startsWith('/admin') || pathname.startsWith('/api/admin');
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow static assets and Next.js internals
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    /\.(ico|png|jpg|jpeg|svg|css|js|woff|woff2|ttf|eot|webp|map|mp4)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const session = await getSessionFromRequest(req);

  // Already authenticated and visiting /login => send to the console.
  // "/" (landing page) stays open for everyone.
  if (session && pathname === '/login') {
    if (session.systemRole === 'ADMIN') {
      return NextResponse.redirect(new URL('/admin/dashboard', req.url));
    } else {
      return NextResponse.redirect(new URL('/workspaces', req.url));
    }
  }

  // Always allow public paths for unauthenticated users
  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  // Not authenticated => redirect to /login (for pages) or 401 (for API)
  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Admin paths require ADMIN role
  if (isAdminPath(pathname) && session.systemRole !== 'ADMIN') {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
    return NextResponse.redirect(new URL('/workspaces', req.url));
  }

  // Inject session info into request headers for downstream use
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-user-id', session.sub);
  requestHeaders.set('x-user-role', session.systemRole);
  requestHeaders.set('x-username', session.username);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};