"use client";

import { motion } from "framer-motion";
import { BarChart3, Briefcase, Clock, TrendingUp } from "lucide-react";

import { SectionHeader } from "@/components/section-header";

/**
 * Why portfolios matter — social proof / stats section.
 *
 * Offers practical prompts for reviewing your own work.
 * Uses a clean card layout.
 */

const stats = [
  {
    icon: Briefcase,
    value: "Show",
    label: "your work",
    description: "Explain your contribution with projects, decisions and concrete examples.",
  },
  {
    icon: TrendingUp,
    value: "Explain",
    label: "your decisions",
    description: "Describe the problem, constraints and approach behind each project.",
  },
  {
    icon: Clock,
    value: "Clarify",
    label: "your story",
    description: "Use focused introductions and purposeful hierarchy so readers can find what matters.",
  },
  {
    icon: BarChart3,
    value: "Learn",
    label: "from references",
    description: "Compare approaches across real examples, then create your own original work.",
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

export function WhyPortfoliosMatter() {
  return (
    <section
      aria-labelledby="why-portfolios-heading"
      data-testid="why-portfolios"
      className="flex flex-col gap-8"
    >
      <SectionHeader
        id="why-portfolios-heading"
        eyebrow="Portfolio fundamentals"
        title="Why portfolios matter"
        description="Four practical ways to make your work and thinking easier to understand."
      />

      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              variants={itemVariants}
              className="spotlight-card group flex flex-col gap-4 p-6"
            >
              <div className="spotlight-inner flex flex-col gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex flex-col gap-1">
                  <p className="font-display text-3xl font-bold tracking-tight text-foreground">
                    {stat.value}
                  </p>
                  <p className="font-mono text-xs font-medium uppercase tracking-widest text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {stat.description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
