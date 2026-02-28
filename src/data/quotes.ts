import type { QuoteDef } from '../core/types';

export const quotes: QuoteDef[] = [
  {
    id: 'q1',
    reflection: '春意初动，形随心定。',
    quote: 'Nature does not hurry, yet everything is accomplished.',
    author: 'Laozi',
    source: 'Tao Te Ching (public domain translation)',
  },
  {
    id: 'q2',
    reflection: '叶有轻重，落点有因。',
    quote: 'In all things of nature there is something of the marvelous.',
    author: 'Aristotle',
    source: 'Works of Aristotle (public domain translation)',
  },
  {
    id: 'q3',
    reflection: '重叠之后，秩序显形。',
    quote: 'Adopt the pace of nature: her secret is patience.',
    author: 'Ralph Waldo Emerson',
    source: 'Essays (public domain)',
  },
  {
    id: 'q4',
    reflection: '复杂并非混乱，而是层次。',
    quote: 'The earth has music for those who listen.',
    author: 'William Shakespeare',
    source: 'Public domain attribution',
  },
  {
    id: 'q5',
    reflection: '终局将至，静观其变。',
    quote: 'Study nature, love nature, stay close to nature.',
    author: 'Frank Lloyd Wright',
    source: 'Public domain publication source',
  },
];

export function getQuoteById(quoteId: string): QuoteDef {
  return quotes.find((item) => item.id === quoteId) ?? quotes[0];
}
