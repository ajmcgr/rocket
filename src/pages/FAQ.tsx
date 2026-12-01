import { Link } from "@/lib/router-compat";
import SiteHeader from "@/components/SiteHeader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { faqSections } from "@/content/rocketFaq";

const answerLink = /\[([^\]]+)\]\((\/[^)]+)\)/g;

function renderAnswer(answer: string) {
  return answer.split("\n").map((paragraph, paragraphIndex) => {
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const match of paragraph.matchAll(answerLink)) {
      const index = match.index ?? 0;
      if (index > cursor) parts.push(paragraph.slice(cursor, index));
      parts.push(
        <Link
          key={paragraphIndex + "-" + index}
          to={match[2]}
          className="font-medium text-sky-700 underline underline-offset-4 hover:text-sky-900 dark:text-sky-300 dark:hover:text-sky-200"
        >
          {match[1]}
        </Link>,
      );
      cursor = index + match[0].length;
    }
    if (cursor < paragraph.length) parts.push(paragraph.slice(cursor));
    return (
      <p key={paragraphIndex} className={paragraphIndex ? "mt-2" : undefined}>
        {parts}
      </p>
    );
  });
}

const FAQ = () => {
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20">
        <header className="text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Frequently asked questions
          </h1>
          <p className="mt-4 text-lg text-neutral-600 dark:text-neutral-300">
            Clear answers about what Rocket does today.
          </p>
          <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
            Looking for setup instructions?{" "}
            <Link
              to="/docs"
              className="font-medium text-brand underline underline-offset-4"
            >
              Explore Rocket Docs
            </Link>{" "}
            for detailed guides and troubleshooting.
          </p>
        </header>

        <nav
          aria-label="FAQ sections"
          className="mt-10 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900 sm:p-7"
        >
          <h2 className="text-lg font-semibold">Jump to a topic</h2>
          <div className="mt-4 grid grid-cols-2 gap-x-2 gap-y-2 sm:gap-x-5 lg:grid-cols-3">
            {faqSections.map((section) => (
              <a
                key={section.id}
                href={"#" + section.id}
                className="min-h-11 rounded-lg px-2 py-2 text-sm font-medium text-sky-700 underline-offset-4 hover:bg-neutral-50 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-sky-300 dark:hover:bg-neutral-800 sm:px-3 sm:text-base"
              >
                {section.title}
              </a>
            ))}
          </div>
        </nav>

        {faqSections.map((section) => (
          <section
            id={section.id}
            key={section.id}
            className="mt-12 scroll-mt-24"
            aria-labelledby={section.id + "-heading"}
          >
            <h2
              id={section.id + "-heading"}
              className="text-2xl font-bold tracking-tight"
            >
              {section.title}
            </h2>
            <Accordion
              type="multiple"
              defaultValue={section.questions.map(({ q }) => q)}
              className="mt-5 space-y-3"
            >
              {section.questions.map(({ q, a }) => (
                <AccordionItem
                  key={q}
                  value={q}
                  className="rounded-xl border border-neutral-200 bg-white px-5 dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <AccordionTrigger className="py-5 text-left font-semibold text-neutral-900 dark:text-white">
                    {q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 leading-7 text-neutral-600 dark:text-neutral-300">
                    {renderAnswer(a)}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        ))}

        <div className="mt-12 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="font-semibold">Still have a question?</p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              Tell us what you need help with.
            </p>
          </div>
          <Link
            to="/contact"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#167ac6] px-5 text-sm font-semibold text-white hover:bg-[#1268aa] sm:mt-0"
          >
            Contact Rocket
          </Link>
        </div>
      </main>
    </div>
  );
};

export default FAQ;
