export interface PromptCommand {
  command: string
  label: string
  category: 'Writing' | 'Analysis' | 'Visuals' | 'Coding' | 'Creative' | 'Productivity'
  description: string
  template: string
}

export const PROMPT_COMMANDS: PromptCommand[] = [
  // Analysis & Reasoning (From Handbook)
  {
    command: '/deepdive',
    label: 'Deep Dive',
    category: 'Analysis',
    description: 'Comprehensive, detailed explanation of concepts and mechanisms.',
    template: '/deepdive Provide a comprehensive, in-depth explanation covering core mechanisms, edge cases, and implications for: ',
  },
  {
    command: '/firstprinciples',
    label: 'First Principles',
    category: 'Analysis',
    description: 'Break down complex topics to fundamental truths.',
    template: '/firstprinciples Break down the following topic to its most fundamental truths and reason up from there: ',
  },
  {
    command: '/eli5',
    label: 'Explain Like I\'m 5',
    category: 'Writing',
    description: 'Explain simply using clear analogies without jargon.',
    template: '/eli5 Explain this concept simply with a relatable analogy as if explaining to a beginner: ',
  },
  {
    command: '/summarize',
    label: 'Summarize',
    category: 'Writing',
    description: 'Summarize key information into concise bullet points.',
    template: '/summarize Summarize the key findings, takeaways, and conclusions from the text in clean bullet points: ',
  },
  {
    command: '/table',
    label: 'Convert to Table',
    category: 'Productivity',
    description: 'Convert unstructured data into a structured comparison table.',
    template: '/table Organize the key data, attributes, and comparisons into a clean markdown table: ',
  },
  {
    command: '/proscons',
    label: 'Pros & Cons',
    category: 'Analysis',
    description: 'Balanced list of advantages vs disadvantages.',
    template: '/proscons List the key advantages, disadvantages, trade-offs, and critical considerations for: ',
  },
  {
    command: '/swot',
    label: 'SWOT Analysis',
    category: 'Analysis',
    description: 'Strengths, Weaknesses, Opportunities, and Threats framework.',
    template: '/swot Perform a structured SWOT analysis (Strengths, Weaknesses, Opportunities, Threats) on: ',
  },
  {
    command: '/actionplan',
    label: 'Step-by-Step Action Plan',
    category: 'Productivity',
    description: 'Create an actionable, phased execution roadmap.',
    template: '/actionplan Create a concrete step-by-step action plan with timeline, milestones, and success metrics for: ',
  },
  {
    command: '/flowchart',
    label: 'Flowchart / Logic Diagram',
    category: 'Visuals',
    description: 'Generate a step-by-step process flowchart in text or Mermaid.',
    template: '/flowchart Generate a step-by-step logical flowchart diagram (using Mermaid syntax) illustrating: ',
  },
  {
    command: '/mindmap',
    label: 'Mind Map',
    category: 'Visuals',
    description: 'Create a hierarchical mind map of connected ideas.',
    template: '/mindmap Create a structured mind map hierarchy showing core themes and sub-branches for: ',
  },
  {
    command: '/code',
    label: 'Write Code',
    category: 'Coding',
    description: 'Write clean, type-safe, production-ready code.',
    template: '/code Write production-ready, well-commented code with error handling for: ',
  },
  {
    command: '/explaincode',
    label: 'Explain Code',
    category: 'Coding',
    description: 'Explain existing code step-by-step.',
    template: '/explaincode Explain how this code works step-by-step, including logic flow and key patterns: ',
  },
  {
    command: '/debug',
    label: 'Find and Fix Bugs',
    category: 'Coding',
    description: 'Identify root causes and provide fixed code.',
    template: '/debug Identify the bug, explain the root cause, and provide the corrected solution for: ',
  },
  {
    command: '/refactor',
    label: 'Refactor Code',
    category: 'Coding',
    description: 'Improve code readability, performance, and structure.',
    template: '/refactor Refactor this code to improve maintainability, performance, and best practices: ',
  },
  {
    command: '/executivebrief',
    label: 'Executive Brief',
    category: 'Writing',
    description: 'High-level executive summary tailored for decision makers.',
    template: '/executivebrief Write a concise executive summary highlighting business impact, risks, and recommendations for: ',
  },
  {
    command: '/brainstorm',
    label: 'Brainstorm Ideas',
    category: 'Creative',
    description: 'Generate 10 creative, out-of-the-box ideas.',
    template: '/brainstorm Generate 10 diverse, innovative, and out-of-the-box ideas for: ',
  },
  {
    command: '/devilsadvocate',
    label: 'Devil\'s Advocate',
    category: 'Analysis',
    description: 'Stress-test assumptions and challenge the perspective.',
    template: '/devilsadvocate Challenge the core assumptions and present counterarguments against: ',
  },
  {
    command: '/rootcause',
    label: '5 Whys Root Cause',
    category: 'Analysis',
    description: 'Drill down to find the underlying root cause.',
    template: '/rootcause Use the 5 Whys technique to analyze the underlying root cause of: ',
  },
  {
    command: '/stepbystep',
    label: 'Step-by-Step Guide',
    category: 'Productivity',
    description: 'Sequential walkthrough for any workflow or task.',
    template: '/stepbystep Provide clear, numbered sequential instructions to accomplish: ',
  },
  {
    command: '/timeline',
    label: 'Chronological Timeline',
    category: 'Visuals',
    description: 'Timeline layout showing sequential events over time.',
    template: '/timeline Construct a clear chronological timeline with dates and key milestones for: ',
  },
]
