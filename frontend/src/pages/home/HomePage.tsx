import { SiteHeader } from './SiteHeader'
import { Hero } from './Hero'
import { HowItWorks } from './HowItWorks'
import { Categories } from './Categories'
import { Promises } from './Promises'
import { ForOrganisers } from './ForOrganisers'
import { ClosingCta } from './ClosingCta'
import { SiteFooter } from './SiteFooter'

/** Public landing page that explains what Encore is. Rendered at "/". */
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <HowItWorks />
        <Categories />
        <Promises />
        <ForOrganisers />
        <ClosingCta />
      </main>
      <SiteFooter />
    </>
  )
}
