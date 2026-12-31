import VoiceAgent from "@/components/VoiceAgent";
import LeadForm from "@/components/LeadForm";

export default function Home() {
  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <a href="#" className="logo"><img src="/wangoes-logo.png" alt="WANGOES" /></a>
          <nav>
            <a href="#about">Why us</a>
            <a href="#contact">Contact</a>
            <a href="#agent" className="btn btn-gold sm">Talk to Aria</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap hero-in">
          <p className="eyebrow">AI voice agents · for every business</p>
          <h1>Give your business<br />a voice that <em>never sleeps.</em></h1>
          <p className="lead">Deploy a natural-sounding AI phone agent that answers questions, qualifies leads and books appointments — on every call, any hour, in any language, for any industry.</p>
          <div className="cta">
            <a href="#agent" className="btn btn-gold">🎙 Try the AI agent</a>
          </div>
          <dl className="stats">
            <div><dt>24/7</dt><dd>Always answering</dd></div>
            <div><dt>40+</dt><dd>Languages supported</dd></div>
            <div><dt>&lt;1s</dt><dd>Response time</dd></div>
          </dl>
        </div>
      </section>

      <section id="agent" className="section agent-sec">
        <VoiceAgent />
      </section>

      <section id="about" className="section">
        <div className="wrap features">
          {[
            ["◎", "Any industry", "One platform, reconfigured in minutes for your business."],
            ["✦", "Instant answers", "Our AI agent replies in seconds, any hour of the day."],
            ["⌂", "Seamless handoff", "From first call to closed deal — one smooth journey."],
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

      <footer className="foot"><div className="wrap">© {new Date().getFullYear()} WANGOES · AI Voice Agent platform · Demo site</div></footer>
    </>
  );
}
