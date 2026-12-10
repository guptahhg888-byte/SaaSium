const copyrightYear = new Date().getFullYear()

export function ProfileFooter({ displayName }: { displayName: string }) {
  return <footer className="full-profile-footer"><span>© {copyrightYear} {displayName}</span><span>Powered by <strong>SaaSium</strong></span></footer>
}
