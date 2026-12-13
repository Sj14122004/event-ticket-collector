import { SiteHeader } from './SiteHeader'
import { Hero } from './Hero'
import { HowItWorks } from './HowItWorks'
import { Categories } from './Categories'
import { Promises } from './Promises'
import { ForOrganisers } from './ForOrganisers'
import { Faq } from './Faq'
import { SiteFooter } from './SiteFooter'

/** Public landing page that explains what Encore is, in the light theme. Rendered at "/". */
export default function HomePage() {
  return (
    <div className="home-light min-h-screen bg-stage text-ink">
      <SiteHeader />
      <main>
        <Hero />
        <HowItWorks />
        <Categories />
        <Promises />
        <ForOrganisers />
        <Faq />
      </main>
      <SiteFooter />
    </div>
  )
}
