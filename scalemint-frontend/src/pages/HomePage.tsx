import { MotionConfig, motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../lib/api';
import { INQUIRIES_PATH, INQUIRY_SERVICES } from '../lib/inquiries';
import './HomePage.css';

const steps = [
  { number: '01', title: 'Understand your business', detail: 'We start with your products, licensed locations, ideal prospects, current follow-up process, and what a good outcome means to you.' },
  { number: '02', title: 'Prepare the foundation', detail: 'Keep ownership of your Meta assets, then grant partner access. We prepare the campaign and lead route, and include a website and Google presence as part of the Meta Ads service.' },
  { number: '03', title: 'Run the 15-day trial', detail: 'Once ads are live, the trial begins. ScaleMint waives its management fee; you pay Meta directly at US$20–US$50 per day.' },
  { number: '04', title: 'Review real follow-up', detail: 'We look at campaign and lead data together. Your team handles contact and records outcomes, so the review can include what happened after a form was submitted.' },
  { number: '05', title: 'Decide whether to continue', detail: 'After the review, choose whether to continue at US$1,500 per month for ScaleMint Meta Ads management. Your advertising budget remains separate and is paid directly to Meta.' },
];
const questions = [
  ['Which markets do you work in?', 'We work with insurance agents and agencies in the United States, United Kingdom, Canada, and Australia. We also take on separately scoped IT projects.'],
  ['What do I pay during the trial?', 'ScaleMint charges no management fee for the 15-day trial. You pay Meta directly for advertising, with a trial budget of US$20–US$50 per day. The trial starts once the ads are live.'],
  ['What happens after the trial?', 'We review the available campaign and lead data together. If you choose to continue, ScaleMint Meta Ads management is US$1,500 per month. Your ad spend is separate; a typical ongoing budget is US$2,000–US$3,000 per month, paid directly to Meta.'],
  ['Who follows up with leads?', 'Your team contacts the leads. ScaleMint brings leads into the agreed destination, notifies you, and gives you a place to track lead status and outcomes.'],
  ['Who owns my Meta account and ad spend?', 'Your business keeps its Meta Page and ad account. You grant ScaleMint partner access for the agreed work, and Meta bills you directly for advertising.'],
  ['Do you guarantee a number of leads or sales?', 'No. Results vary with the market, offer, campaign, budget, and follow-up. We review the data available and explain its limits rather than promise a result.'],
  ['Is a website included with Meta Ads?', 'Yes. A website and Google presence are included at no extra charge as part of the Meta Ads service.'],
  ['What does ScaleMint IT Services provide?', 'We build business applications, including agency management applications, websites, and other custom IT solutions. Each IT project is scoped and priced separately.'],
  ['Who works on my project?', 'The team responsible for your service handles the work. Paid media, web design, search visibility, and IT teams coordinate when your project needs more than one service.'],
  ['Where do my leads go?', 'We connect your campaign forms to an agreed destination, such as your CRM or a spreadsheet. Your team can follow up on new inquiries and track their progress.'],
  ['How much do IT Services cost?', 'IT Services pricing is not fixed. We review your requirements and provide a project-specific scope and quote.'],
  ['How do I access the client workspace?', 'ScaleMint sets up access during onboarding. Once you have an account, use Client Login to access your workspace.'],
];

function InquiryForm({ service, onServiceChange }: { service: string; onServiceChange: (service: string) => void }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus('sending');
    try {
      const fields = Object.fromEntries(new FormData(form));
      const response = await fetch(`${API_BASE_URL}${INQUIRIES_PATH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      if (response.status !== 201) throw new Error('Inquiry was not accepted');
      form.reset();
      onServiceChange('');
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  return (
    <form className="sm-inquiry" onSubmit={submit}>
      <h3>Project inquiry</h3>
      <div className="sm-fields">
        <label>Name<input name="name" autoComplete="name" required maxLength={100} /></label>
        <label>Work email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Business name<input name="business" autoComplete="organization" required maxLength={150} /></label>
        <label>Phone <small>(optional)</small><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        <label className="sm-field-wide">What can we help with?
          <select name="service" value={service} onChange={(event) => onServiceChange(event.target.value)} required>
            <option value="" disabled>Select a service</option>
            {Object.entries(INQUIRY_SERVICES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="sm-field-wide">Project details <small>(optional)</small>
          <textarea name="message" rows={3} maxLength={2000} placeholder="Tell us about your goals or target market." />
        </label>
      </div>
      <button className="sm-button" type="submit" disabled={status === 'sending'}>
        {status === 'sending' ? 'Sending…' : 'Send Inquiry'}
      </button>
      <p className="sm-form-status" role="status">
        {status === 'sent' && 'Thanks. Your inquiry has been received.'}
        {status === 'error' && 'We couldn’t save your inquiry. Your details are still here. Please try again.'}
      </p>
    </form>
  );
}

function WorkspacePreview() {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div className="sm-workspace" initial={reducedMotion ? false : { opacity: 0, y: 28, rotate: 1.2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: reducedMotion ? 0 : 1, delay: reducedMotion ? 0 : .25, ease: [.22, 1, .36, 1] }} aria-label="Illustrative ScaleMint client workspace preview">
      <div className="sm-workspace-top"><span className="sm-window-dots"><i /><i /><i /></span><span>ScaleMint / Client workspace</span><span className="sm-live"><i /> Workspace preview</span></div>
      <div className="sm-workspace-content">
        <div className="sm-workspace-heading"><div><span className="sm-overline">LEAD INBOX</span><h2>Every inquiry.<br />One clear next step.</h2></div><span className="sm-date">Campaign overview <b>↗</b></span></div>
        <div className="sm-workspace-stats"><div><span>New inquiries</span><strong>Lead activity</strong><small>Updates as leads arrive</small></div><div><span>Follow-up</span><strong>In your hands</strong><small>Your team contacts each lead</small></div><div><span>Campaign</span><strong>Visible together</strong><small>Review lead and ad data</small></div></div>
        <div className="sm-inbox-label"><span>RECENT INQUIRIES</span><span>Source <b>All sources⌄</b></span></div>
        <div className="sm-lead-row"><span className="sm-avatar">IN</span><span className="sm-lead-name"><b>New inquiry</b><small>Website form · just received</small></span><span className="sm-status">New</span><span className="sm-arrow">↗</span></div>
        <div className="sm-lead-row"><span className="sm-avatar sm-avatar-green">MF</span><span className="sm-lead-name"><b>Meta instant form</b><small>Campaign lead · ready to review</small></span><span className="sm-status sm-status-warm">Follow up</span><span className="sm-arrow">↗</span></div>
        <p className="sm-preview-foot"><span>Illustrative workspace preview</span><span>Client team follows up and updates outcomes</span></p>
      </div>
      <motion.div className="sm-float-note" animate={reducedMotion ? undefined : { y: [0, -7, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}><span className="sm-float-check">✓</span><span><b>A lead comes in</b><small>Your team gets the next move</small></span></motion.div>
    </motion.div>
  );
}

function ClientJourney() {
  const reducedMotion = useReducedMotion();
  return <section className="sm-journey" id="process" aria-labelledby="journey-title"><div className="sm-wrap"><div className="sm-journey-heading"><div><p className="sm-kicker">A straightforward working relationship</p><h2 id="journey-title">Know what happens<br />before you say yes.</h2></div><p>Here is the path from first conversation to a decision about continuing. The trial starts only after the campaign is ready and live.</p></div><ol className="sm-journey-list">{steps.map((step, index) => <motion.li key={step.number} className="sm-journey-step" initial={reducedMotion ? false : { opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: reducedMotion ? 0 : .65, delay: reducedMotion ? 0 : index * .07, ease: [.22, 1, .36, 1] }}><span className="sm-step-number">{step.number}</span><div><h3>{step.title}</h3><p>{step.detail}</p></div><span className="sm-step-mark" aria-hidden="true">↗</span></motion.li>)}</ol></div></section>;
}
function Reveal({ children, className, delay = 0, id }: { children: React.ReactNode; className?: string; delay?: number; id?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      id={id}
      initial={reducedMotion ? false : { opacity: 0, y: 42, scale: 0.985, filter: 'blur(7px)' }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.16, margin: '0px 0px -8% 0px' }}
      transition={{ duration: reducedMotion ? 0 : 0.85, delay: reducedMotion ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const [service, setService] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scrollProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });

  return (
    <MotionConfig reducedMotion="user">
      <div className="sm-home" id="top">
        <motion.div className="sm-scroll-progress" style={{ scaleX: scrollProgress }} aria-hidden="true" />
        <header className="sm-header" onKeyDown={(event) => {
          if (event.key === 'Escape' && (menuOpen || servicesOpen)) {
            setMenuOpen(false);
            setServicesOpen(false);
            menuButton.current?.focus();
          }
        }}>
          <div className="sm-wrap sm-header-inner">
            <a className="sm-brand" href="#top" onClick={() => setMenuOpen(false)}>ScaleMint<span> Media</span></a>
            <button
              className="sm-menu-toggle"
              type="button"
              ref={menuButton}
              aria-expanded={menuOpen}
              aria-controls="sm-main-nav"
              onClick={() => { setMenuOpen(!menuOpen); setServicesOpen(false); }}
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
            <nav id="sm-main-nav" className={menuOpen ? 'sm-nav-open' : undefined} aria-label="Main navigation">
              <div className={`sm-nav-services${servicesOpen ? ' is-open' : ''}`}>
                <button type="button" aria-expanded={servicesOpen} aria-controls="sm-services-dropdown" onClick={() => setServicesOpen(!servicesOpen)}>Services <span aria-hidden="true">⌄</span></button>
                <div id="sm-services-dropdown" className="sm-nav-dropdown">
                  <a href="#meta-ads" onClick={() => { setMenuOpen(false); setServicesOpen(false); }}>Meta Ads</a>
                  <a href="#it-services" onClick={() => { setMenuOpen(false); setServicesOpen(false); }}>IT Services</a>
                </div>
              </div>
              <a href="#process" onClick={() => { setMenuOpen(false); setServicesOpen(false); }}>Process</a>
              <a href="#pricing" onClick={() => { setMenuOpen(false); setServicesOpen(false); }}>Pricing</a>
              <a href="#faq" onClick={() => { setMenuOpen(false); setServicesOpen(false); }}>FAQs</a>
            </nav>
            <Link className="sm-login" to={user ? '/workspaces' : '/login'}>
              {user ? 'Open Workspace' : 'Client Login'}
            </Link>
          </div>
        </header>

        <main>
          <section className="sm-hero">
            <div className="sm-wrap sm-hero-grid">
              <div className="sm-intro">
                <motion.div initial={reducedMotion ? false : { opacity: 0, y: 38 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}>
                  <p className="sm-kicker">Meta campaigns for independent insurance agents</p>
                  <h1>More than ads. A lead system built for <em>insurance.</em></h1>
                </motion.div>
                <motion.div className="sm-intro-offer" initial={reducedMotion ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.8, delay: reducedMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}>
                  <p className="sm-lead">We pair Meta campaigns with the website and lead workflow behind them—so your team can see every inquiry, follow up, and share what happened. Your account, your ad budget, your client relationship.</p>
                  <div className="sm-actions">
                    <a className="sm-button" href="#contact" onClick={() => setService('Paid Ads')}>Plan a campaign</a>
                    <a className="sm-text-link" href="#process">See how the trial works <span aria-hidden="true">↓</span></a>
                  </div>
                  <p className="sm-hero-note">15 days · US$20–US$50/day to Meta · US$0 ScaleMint management fee</p>
                  <ul className="sm-hero-proof" aria-label="How ScaleMint works">
                    <li><span aria-hidden="true">01</span>Clear scope before launch</li>
                    <li><span aria-hidden="true">02</span>Your account, your ad spend</li>
                    <li><span aria-hidden="true">03</span>Lead follow-up stays with you</li>
                  </ul>
                </motion.div>
              </div>

              <WorkspacePreview />
            </div>
          </section>

          <section id="services" className="sm-section">
            <div className="sm-wrap">
              <Reveal className="sm-section-heading">
                <p className="sm-kicker">Two teams. One place to start.</p>
                <h2>What can ScaleMint help you build?</h2>
                <p>Choose the service that fits your next move. Meta Ads is built around insurance growth; IT Services is scoped to your business requirements.</p>
              </Reveal>
              <div className="sm-team-grid sm-service-grid">
                <Reveal id="meta-ads" className="sm-service" delay={0.06}>
                  <p className="sm-kicker">01 · Meta Ads for insurance agents</p>
                  <h3>Plan, launch, and manage your Meta campaigns.</h3>
                  <p>ScaleMint helps with campaign setup, partner access, launch, ongoing management, and performance review. Your business keeps ownership of its Meta assets and pays Meta directly for ad spend.</p>
                  <a className="sm-text-link" href="#process">See the campaign process and 15-day trial</a>
                </Reveal>
                <Reveal className="sm-service" delay={0.16}>
                  <p className="sm-kicker">02 · IT Services</p>
                  <h3>Business applications, agency tools, and websites.</h3>
                  <p>We build agency management applications, business software, and customer-facing websites, along with custom integrations and tools. Each IT project is scoped to your requirements and quoted separately.</p>
                  <a className="sm-text-link" href="#it-services">Explore IT Services</a>
                </Reveal>
              </div>
            </div>
          </section>
          <ClientJourney />

          <section className="sm-section sm-control">
            <div className="sm-wrap sm-split">
              <Reveal className="sm-section-heading">
                <p className="sm-kicker">Clear responsibilities</p>
                <h2>No mystery around access, ad spend, or the next step.</h2>
              </Reveal>
              <Reveal className="sm-control-list" delay={0.12}>
                <div><span>01</span><p><strong>Your Meta assets</strong>Stay in your business accounts. ScaleMint gets only the access needed for the agreed work.</p></div>
                <div><span>02</span><p><strong>Your advertising spend</strong>Is paid by you directly to Meta, separate from any ScaleMint service fee.</p></div>
                <div><span>03</span><p><strong>Your lead follow-up</strong>Is handled by your team. ScaleMint helps organize and report the inquiry workflow.</p></div>
                <div><span>04</span><p><strong>Your decision after the trial</strong>Comes after a review. If you continue, Meta Ads management is US$1,500 per month; ad spend is separate.</p></div>
              </Reveal>
            </div>
          </section>

          <section id="pricing" className="sm-section sm-pricing">
            <div className="sm-wrap">
              <Reveal className="sm-section-heading">
                <p className="sm-kicker">Trial &amp; pricing</p>
                <h2>Know exactly what goes to Meta—and what goes to ScaleMint.</h2>
              </Reveal>
              <div className="sm-prices">
                <Reveal className="sm-price" delay={0.06}>
                  <h3>ScaleMint Meta Ads management</h3>
                  <strong>US$1,500 <small>/ month</small></strong>
                  <p>Monthly management fee after the 15-day free trial. No ScaleMint management fee during the trial.</p>
                </Reveal>
                <Reveal className="sm-price" delay={0.16}>
                  <h3>Trial ad budget</h3>
                  <strong>US$20–US$50 <small>/ day</small></strong>
                  <p>Paid directly to Meta by your business while the 15-day trial is running.</p>
                </Reveal>
                <Reveal className="sm-price" delay={0.26}>
                  <h3>Typical ongoing Meta ad budget</h3>
                  <strong>US$2,000–3,000 <small>/ month</small></strong>
                  <p>Paid directly to Meta. Your actual budget is agreed before any campaign launches.</p>
                </Reveal>
              </div>
              <p className="sm-pricing-note">The US$1,500/month ScaleMint management fee is separate from your Meta ad spend, which you pay directly to Meta. USD figures are indicative; we confirm your ad account’s billing currency before launch. Results vary by market, offer, budget, and follow-up.</p>
            </div>
          </section>

          <section id="it-services" className="sm-section sm-it-section">
            <div className="sm-wrap sm-split sm-it-content">
              <Reveal className="sm-section-heading">
                <p className="sm-kicker">Dedicated IT &amp; web design team</p>
                <h2>IT solutions built around how your business works.</h2>
                <p>We build business applications—including software to manage agencies—along with websites and other custom IT solutions. Share your requirements and we’ll define the scope, timeline, and project-specific price. IT Services are available independently of Meta Ads.</p>
                <div className="sm-actions">
                  <a className="sm-button" href="#contact" onClick={() => setService('IT Services')}>Request an IT Quote</a>
                </div>
              </Reveal>
              <Reveal className="sm-it-delivery">
                <h3>What to include in your inquiry</h3>
                <dl>
                  <div><dt>Your current setup</dt><dd>The tools or systems you use today.</dd></div>
                  <div><dt>The outcome you need</dt><dd>The problem to solve and what a successful delivery looks like.</dd></div>
                  <div><dt>Timing and constraints</dt><dd>Any deadline, budget range, or technical dependency we should know about.</dd></div>
                </dl>
              </Reveal>
            </div>
          </section>

          <section id="faq" className="sm-section">
            <div className="sm-wrap sm-split">
              <Reveal className="sm-section-heading">
                <p className="sm-kicker">FAQs</p>
                <h2>Straight answers before we start.</h2>
              </Reveal>
              <div className="sm-questions">
                {questions.map(([question, answer]) => (
                  <details key={question}>
                    <summary>{question}</summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section id="contact" className="sm-contact">
            <div className="sm-wrap sm-split">
              <Reveal>
              <p className="sm-kicker">Work with ScaleMint</p>
              <h2>Let’s map out your next move.</h2>
              <p>Share your business, target market, or IT requirements. Meta Ads includes a free website and Google presence, then costs US$1,500 per month after the trial. IT projects are quoted to scope.</p>
              </Reveal>
              <InquiryForm service={service} onServiceChange={setService} />
            </div>
          </section>
        </main>

        <footer className="sm-footer">
          <div className="sm-wrap">
            <a className="sm-brand" href="#top">ScaleMint<span> Media</span></a>
            <Link to={user ? '/workspaces' : '/login'}>{user ? 'Open Workspace' : 'Client Login'}</Link>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}


