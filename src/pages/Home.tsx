import ExhibitionHall from '../components/ExhibitionHall.tsx'
import SiteFooter from '../components/SiteFooter.tsx'
import SiteHeader from '../components/SiteHeader.tsx'

export default function Home() {
  return (
    <div className="home">
      <ExhibitionHall />
      <div className="grain" aria-hidden="true" />
      <SiteHeader />
      <main className="title">
        <h1 className="title__name reveal">REALMS</h1>
        <p className="title__subtitle reveal">Interactive Realities</p>
        <p className="title__text reveal">
          A collection of real-time, interactive simulations exploring the boundaries of physical and
          digital reality.
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
