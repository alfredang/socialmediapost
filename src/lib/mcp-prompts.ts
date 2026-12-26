// Ready-made requests. MCP clients list them as prompts, and /mcp shows the same
// ones to copy.

export interface McpPrompt {
  name: string;
  title: string;
  description: string;
  argument: { name: string; description: string };
  text: (value: string) => string;
}

export const PROMPTS: McpPrompt[] = [
  {
    name: "post_video",
    title: "Post a video everywhere",
    description: "Write the words and post one video to YouTube, TikTok and Instagram",
    argument: { name: "video", description: "File path or link" },
    text: (v) =>
      `Post ${v} to my YouTube, TikTok and Instagram. Ask me what it's about if you can't tell, write a title, captions and hashtags for each network, and show me everything before you post.`,
  },
  {
    name: "post_from_lahlah_video",
    title: "Export from LahLah Video and post",
    description: "Export the open LahLah Video project and post it",
    argument: { name: "project", description: "Project name" },
    text: (v) =>
      `Export ${v} from LahLah Video as a vertical MP4, upload it to LahLah Post, and write a title, captions and hashtags from what is said in it. Show me the words, then post it to YouTube, TikTok and Instagram Reels once I say yes.`,
  },
  {
    name: "research_topic",
    title: "See what works on a topic",
    description: "Study recent YouTube videos before filming",
    argument: { name: "topic", description: "What your video is about" },
    text: (v) =>
      `Search YouTube for ${v} over the last 90 days, sorted by views. Tell me what the most-watched titles have in common, which angles are missing, and suggest 5 titles for my own video.`,
  },
  {
    name: "study_channel",
    title: "Study another channel",
    description: "Learn from a channel's latest videos",
    argument: { name: "channel", description: "@handle" },
    text: (v) => `Look at the latest videos from ${v}. Which got the most views, what do they share, and what could I try on my channel?`,
  },
  {
    name: "learn_from_results",
    title: "Learn from my own posts",
    description: "Compare your published posts",
    argument: { name: "goal", description: "What you want more of" },
    text: (v) => `Look at how my recent posts did on each network. I want more ${v}. What should I do more of, what should I stop, and what should I post next?`,
  },
  {
    name: "plan_week",
    title: "Schedule a week of posts",
    description: "Turn a folder of clips into a schedule",
    argument: { name: "clips", description: "File paths or links" },
    text: (v) =>
      `I have these clips: ${v}. Write the title, captions and hashtags for each, suggest a posting time for each one this week in my time zone, and schedule them after I approve the plan.`,
  },
];

export const listPrompts = () =>
  PROMPTS.map(({ name, title, description, argument }) => ({ name, title, description, arguments: [{ ...argument, required: true }] }));

export function getPrompt(name: string, args: Record<string, unknown>) {
  const p = PROMPTS.find((x) => x.name === name);
  if (!p) return null;
  const v = args[p.argument.name];
  return {
    description: p.description,
    messages: [{ role: "user", content: { type: "text", text: p.text(typeof v === "string" && v.trim() ? v.trim() : `[${p.argument.name}]`) } }],
  };
}
