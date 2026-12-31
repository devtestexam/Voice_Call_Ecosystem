import { getProperties } from "@/lib/sheets";
import PropertyGrid from "@/components/PropertyGrid";
import VoiceAgent from "@/components/VoiceAgent";
import LeadForm from "@/components/LeadForm";

export const revalidate = 60; // refresh listings from Google Sheets every minute

export default async function Home() {
  const properties = await getProperties();
  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <a href="#" className="logo"><img src="/wangoes-logo.png" alt="WANGOES" /></a>
          <nav>
            <a href="#listings">Listings</a>
            <a href="#about">Why us</a>
            <a href="#contact">Contact</a>
            <a href="#agent" className="btn btn-gold sm">Talk to Aria</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap hero-in">
          <p className="eyebrow">Curated homes · Austin &amp; Hill Country</p>
          <h1>Find the home that<br />feels like <em>yours.</em></h1>
          <p className="lead">Browse hand-picked properties, or simply tell our AI concierge what you’re looking for — she’s awake 24/7 and happy to book your viewing.</p>
          <div className="cta">
            <a href="#listings" className="btn btn-gold">Explore listings</a>
            <a href="#agent" className="btn btn-ghost">🎙 Try the AI agent</a>
          </div>
          <dl className="stats">
            <div><dt>$480M+</dt><dd>Sold in 2025</dd></div>
            <div><dt>1,200</dt><dd>Happy families</dd></div>
            <div><dt>24/7</dt><dd>AI concierge</dd></div>
          </dl>
        </div>
      </section>

      <section id="listings" className="section">
        <div className="wrap">
          <p className="eyebrow dark">Featured</p>
          <h2>Properties we love right now</h2>
          <PropertyGrid properties={properties} />
        </div>
      </section>

      <section id="agent" className="section agent-sec">
        <VoiceAgent />
      </section>

      <section id="about" className="section">
        <div className="wrap features">
          {[
            ["◎", "Local expertise", "Agents who live in the neighbourhoods they sell."],
            ["✦", "Instant answers", "Our AI concierge replies in seconds, any hour."],
            ["⌂", "Seamless viewings", "From first call to keys — one smooth journey."],
          ].map(([i, t, d]) => (
            <div className="feat" key={t}><span>{i}</span><h3>{t}</h3><p>{d}</p></div>
          ))}
        </div>
      </section>

      <section id="contact" className="section contact">
        <div className="wrap contact-grid">
          <div>
            <p className="eyebrow dark">Contact</p>
            <h2>Prefer a human? We’ll call you.</h2>
            <p className="muted-d">Leave your details and one of our advisors will reach out within a business day.</p>
          </div>
          <LeadForm />
        </div>
      </section>

      <footer className="foot"><div className="wrap">© {new Date().getFullYear()} WANGOES Real Estate · Demo site</div></footer>
    </>
  );
}
