// components/business-kit-landing.tsx
import { ArrowDown, ArrowRight, Check, FileText, Layers3, Sparkles } from 'lucide-react'

const chapters = [
  { number: '01', title: 'Find your useful skill', detail: 'Turn what people already ask you for into a teachable idea.' },
  { number: '02', title: 'Choose a real reader', detail: 'Get specific about who needs your knowledge and what is stuck.' },
  { number: '03', title: 'Shape a booklet people need', detail: 'Score ideas, write a clear brief, and build an outline worth approving.' },
  { number: '04', title: 'Create, publish, learn', detail: 'Interview with AI, design your PDF, list it honestly, and find your first buyers.' },
]

const included = [
  'Fillable worksheets that turn your experience into a clear booklet brief',
  'Copy-and-paste prompts for the AI interview, booklet design, and video ideas',
  'A practical 60-day organic video playbook and weekly tracker',
  'An honest launch checklist—with no income promises or fake shortcuts',
]

export function BusinessKitLanding({ priceLabel }: { priceLabel: string | null }) {
  const withPrice = (label: string) => (priceLabel ? `${label} — ${priceLabel}` : label)

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="Cirfan home">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </a>
        <a className="header-link" href="#inside">Inside the kit <ArrowDown aria-hidden="true" size={15} /></a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-dot" /> THE PRACTICAL STARTING POINT</p>
          <h1>Make what you know<br />your <span>first PDF.</span></h1>
          <p className="hero-lede">The fill-in-the-blanks kit to help you turn a skill you already have into a useful booklet—and get it ready to sell, with AI as your co-creator.</p>
          <div className="hero-actions">
            <a className="button-primary" href="/purchase">
              {withPrice('Get your kit')} <ArrowRight aria-hidden="true" size={17} />
            </a>
            <span className="micro-note">A practical guide. No get-rich-quick promises.</span>
          </div>
          <div className="hero-proof" aria-label="Kit details">
            <span><FileText aria-hidden="true" size={16} /> 15-page fillable PDF</span>
            <span><Layers3 aria-hidden="true" size={16} /> 8 guided parts</span>
            <span><Sparkles aria-hidden="true" size={16} /> AI prompts included</span>
          </div>
        </div>

        <div className="hero-art" aria-label="Preview of the Build a PDF Business With AI workbook">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="book-shadow" />
          <article className="book-cover">
            <div className="cover-topline"><span>THE CREATOR’S FIELD GUIDE</span><span>VOL. 01</span></div>
            <div className="cover-rule" />
            <div className="cover-title">Build a<br />PDF Business<br /><span>With AI</span></div>
            <p className="cover-copy">Turn what you know into<br />a booklet worth selling.</p>
            <div className="cover-bottom"><span>8 PARTS · FILLABLE WORKSHEETS</span><span className="cover-stamp">C</span></div>
          </article>
          <div className="floating-note"><span className="note-check"><Check aria-hidden="true" size={15} /></span><span><strong>Your know-how,</strong><br />made a little more useful.</span></div>
        </div>
        <div className="hero-caption">A WORKBOOK FOR YOUR FIRST DIGITAL PRODUCT <span>—</span> NOT A PROMISE OF EASY MONEY</div>
      </section>

      <section className="intro-section" id="inside">
        <div className="section-heading">
          <p className="eyebrow">A BETTER WAY TO BEGIN</p>
          <h2>Start with what you know.<br /><span>Build it one honest step at a time.</span></h2>
        </div>
        <p className="intro-text">You don’t need a huge audience or a fully formed idea. This kit helps you uncover the helpful thing you can teach, shape it into a clear PDF, and make a thoughtful plan to find the people who need it.</p>
      </section>

      <section className="journey-section" aria-labelledby="journey-title">
        <div className="journey-heading">
          <p className="eyebrow">THE ROADMAP</p>
          <h2 id="journey-title">From “I could help with that”<br />to ready-to-list.</h2>
        </div>
        <div className="chapter-list">
          {chapters.map((chapter) => (
            <article className="chapter-row" key={chapter.number}>
              <span className="chapter-number">{chapter.number}</span>
              <h3>{chapter.title}</h3>
              <p>{chapter.detail}</p>
              <ArrowRight className="chapter-arrow" aria-hidden="true" size={17} />
            </article>
          ))}
        </div>
      </section>

      <section className="included-section">
        <div className="included-card">
          <div className="included-left">
            <p className="eyebrow">INSIDE YOUR DOWNLOAD</p>
            <h2>Everything you need<br />to make a first draft.</h2>
            <a className="text-link" href="/purchase">{withPrice('Get the kit')} <ArrowRight aria-hidden="true" size={16} /></a>
          </div>
          <ul className="included-list">
            {included.map((item) => <li key={item}><Check aria-hidden="true" size={17} /> <span>{item}</span></li>)}
          </ul>
        </div>
      </section>

      <section className="closing-section">
        <p className="eyebrow">YOUR FIRST STEP IS SMALL</p>
        <h2>You already know something<br />someone else wants to learn.</h2>
        <p>Give it a shape. Make it useful. Let this kit help you get started.</p>
        <a className="button-primary" href="/purchase">{withPrice('Get your copy')} <ArrowRight aria-hidden="true" size={17} /></a>
        <span className="closing-disclaimer">No income is promised or implied. Your results depend on your skills, audience, and effort.</span>
      </section>

      <footer className="site-footer">
        <a className="wordmark" href="#top" aria-label="Cirfan home"><span className="wordmark-mark">C</span><span>CIRFAN</span></a>
        <p>Useful knowledge deserves a good format.</p>
        <span>© {new Date().getFullYear()} Cirfan</span>
      </footer>
    </main>
  )
}
