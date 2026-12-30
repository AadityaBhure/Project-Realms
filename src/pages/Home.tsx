import ExhibitionHall from '../components/ExhibitionHall.tsx'
import SiteFooter from '../components/SiteFooter.tsx'
import SiteHeader from '../components/SiteHeader.tsx'

const ADRIFT = '/adrift/'

export default function Home() {
  return (
    <div className="home">
      <ExhibitionHall />
      <div className="grain" aria-hidden="true" />
      {/* The doorway itself can be pressed too. The link below says the same to keyboards and screen readers. */}
      <a className="doorway" href={ADRIFT} tabIndex={-1} aria-hidden="true" />
      <SiteHeader />
      <main className="title">
        <h1 className="title__name reveal">REALMS</h1>
        <p className="title__subtitle reveal">Interactive Realities</p>
        <p className="title__text reveal">
          A collection of real-time, interactive simulations exploring the boundaries of physical and
          digital reality.
        </p>
        <p className="title__open reveal">
          <a className="enter" href={ADRIFT}>
            Step aboard Adrift
          </a>
          <span>A wooden yacht of your own on an endless sea.</span>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
