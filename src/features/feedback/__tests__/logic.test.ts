import { feedbackProblem } from '../logic';

describe('feedbackProblem', () => {
  it('asks for the kind, then the message', () => {
    expect(feedbackProblem(null, 'Hi')).toBe('kind');
    expect(feedbackProblem('idea', '   ')).toBe('text');
    expect(feedbackProblem('problem', 'The chart is blank')).toBeNull();
  });
});
