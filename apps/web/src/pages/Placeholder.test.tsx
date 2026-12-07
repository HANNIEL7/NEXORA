import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Placeholder } from './Placeholder';

describe('Placeholder', () => {
  it('displays the development message for unfinished screens', () => {
    const markup = renderToStaticMarkup(<Placeholder title="Mercado" />);

    expect(markup).toContain('>EM DESENVOLVIMENTO</p>');
  });
});
