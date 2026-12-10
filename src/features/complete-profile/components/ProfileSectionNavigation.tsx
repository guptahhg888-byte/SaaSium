import type { ProfileSection } from '../types/completeProfile.types'
import { navigationLabel } from '../utils/profileSection.utils'

export function ProfileSectionNavigation({ sections }: { sections: ProfileSection[] }) {
  return <>
    <nav className="full-profile-desktop-nav" aria-label="Profile sections">{sections.map((section) => <a key={section.id} href={`#${section.id}`}>{navigationLabel(section)}</a>)}</nav>
    <details className="full-profile-mobile-nav"><summary>Sections</summary><nav aria-label="Profile sections">{sections.map((section) => <a key={section.id} href={`#${section.id}`}>{navigationLabel(section)}</a>)}</nav></details>
  </>
}
