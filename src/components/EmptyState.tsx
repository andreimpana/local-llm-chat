import { BookOpen, Calculator, Code, Feather, Newspaper } from 'lucide-react';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Working late?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function EmptyState({ model, hasDocs, onPick }: { model: string; hasDocs: boolean; onPick: (text: string) => void }) {
  const ideas = [
    { icon: Newspaper, title: 'Catch up on the news', prompt: 'What are the top news headlines today?' },
    { icon: Calculator, title: 'Do some math', prompt: 'What is 17.5% of 2,340, plus 13% tax?' },
    { icon: Code, title: 'Explain code', prompt: 'Explain recursion with a short Python example' },
    hasDocs
      ? { icon: BookOpen, title: 'Ask your documents', prompt: 'Summarize the key points of my documents' }
      : { icon: Feather, title: 'Write something', prompt: 'Write a haiku about the first snow of winter' },
  ];
  return (
    <div className="empty">
      <div className="empty-logo"><img src="/favicon.svg" alt="" /></div>
      <h1>{greeting()}</h1>
      <p>{model ? <>Chatting with <strong>{model}</strong>, running privately on your computer.</> : 'Connecting to Ollama…'}</p>
      <div className="ideas">
        {ideas.map(({ icon: Icon, title, prompt }) => (
          <button key={title} className="idea" onClick={() => onPick(prompt)}>
            <Icon size={18} />
            <span className="idea-title">{title}</span>
            <span className="idea-prompt">{prompt}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
