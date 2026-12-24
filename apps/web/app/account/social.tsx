export function SocialButtons() {
  return (
    <>
      <div className="divider">Hoặc tiếp tục với</div>
      <div className="providers">
        <a href="/api/auth/google/start" aria-label="Tiếp tục với Google">
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.15a11 11 0 0 0 0 9.86Z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.55 10.55 0 0 0 12 1 11 11 0 0 0 2.15 7.07l3.69 2.84A6.56 6.56 0 0 1 12 5.38Z"
            />
          </svg>
          Google
        </a>
        <a href="/api/auth/facebook/start" aria-label="Tiếp tục với Facebook">
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="12" fill="#0866ff" />
            <path
              fill="white"
              d="M13.8 24v-9.1h3l.5-3.5h-3.5V9c0-1 .5-1.9 2-1.9h1.7V4.2c-.6-.1-1.7-.2-2.7-.2-2.8 0-4.7 1.7-4.7 4.8v2.6H7v3.5h3.1V24Z"
            />
          </svg>
          Facebook
        </a>
      </div>
    </>
  );
}
