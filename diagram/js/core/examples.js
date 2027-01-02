/* Slop Diagram: the examples to start from, as Mermaid flowchart text (sample content: the same in every language).
 * A UMD module (window.SlopDiagram.examples, or require() in Node): [{ id, text }]; the page names them from its tables
 * (diagram.ex.<id>). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).examples = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  return [
    { id: 'flow', text: [   // i18n-ignore: sample content
      'flowchart TD',
      '    A([Start]) --> B[Write the first draft]',
      '    B --> C{Does it work?}',
      '    C -->|Yes| D[Share it]',
      '    C -->|No| E[Fix the problem]',
      '    E --> B',
      '    D --> F([Done])',
      '    style D fill:#bbf7d0,stroke:#15803d',
      '    style E fill:#fed7aa,stroke:#c2410c',
    ].join('\n') + '\n' },
    { id: 'signin', text: [   // i18n-ignore: sample content
      'flowchart LR',
      '    A([Open the app]) --> B{Signed in?}',
      '    B -->|Yes| H[Home page]',
      '    B -->|No| C[Sign-in form]',
      '    C --> D[(Accounts)]',
      '    D --> E{Password right?}',
      '    E -->|Yes| H',
      '    E -.->|No, 3 tries| F>Wait 5 minutes]',
      '    F -.-> C',
    ].join('\n') + '\n' },
    { id: 'order', text: [   // i18n-ignore: sample content
      'flowchart TD',
      '    A((Order in)) --> B[Check stock]',
      '    B --> C{In stock?}',
      '    C -->|Yes| D[Pack and ship]',
      '    C -->|No| E[Order from supplier]',
      '    E --> F[(Purchase orders)]',
      '    E -.-> B',
      '    D ==> G[Send invoice]',
      '    G --> H((Paid))',
      '    style A fill:#bfdbfe,stroke:#1d4ed8',
      '    style H fill:#bbf7d0,stroke:#15803d',
    ].join('\n') + '\n' },
  ];
});
