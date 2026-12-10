import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StructuredText } from '../client/src/components/StructuredText.js';

describe('structured research text', () => {
  it('renders Markdown headings, lists, tables, emphasis, and safe external links', () => {
    const markup = renderToStaticMarkup(createElement(StructuredText, {
      text: [
        '# Findings',
        '',
        'The *reported* value is **14.8%**. See [filing](https://example.com/filing).',
        '',
        '- First point',
        '- Second point',
        '',
        '| Metric | Value |',
        '| --- | --- |',
        '| Margin | 18% |'
      ].join('\n')
    }));

    expect(markup).toContain('<h3>Findings</h3>');
    expect(markup).toContain('<em>reported</em>');
    expect(markup).toContain('<strong>14.8%</strong>');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('<ul>');
    expect(markup).toContain('<th scope="col">Metric</th>');
    expect(markup).toContain('<td>18%</td>');
  });

  it('does not turn unsafe Markdown destinations into clickable links', () => {
    const markup = renderToStaticMarkup(createElement(StructuredText, {
      text: '[unsafe](javascript:alert) and <script>alert(1)</script>'
    }));

    expect(markup).not.toContain('href="javascript:');
    expect(markup).not.toContain('<script>');
    expect(markup).toContain('[unsafe](javascript:alert)');
    expect(markup).toContain('&lt;script&gt;');
  });
});
