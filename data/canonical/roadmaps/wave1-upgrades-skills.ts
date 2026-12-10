import type { Wave1RoadmapSpec } from './wave1-merge.js';

export const WAVE1_SKILL_UPGRADES: Wave1RoadmapSpec[] = [
  {
    slug: 'javascript',
    groups: [
      { id: 'js-foundations', title: 'Ngữ pháp, Kiểu dữ liệu & Tư duy Lập trình', order: 0 },
      { id: 'js-runtime-oop', title: 'Scope, Closures, Prototype & `this` Binding', order: 1 },
      { id: 'js-async-browser', title: 'Bất đồng bộ, DOM/HTTP & Nền tảng TypeScript', order: 2 },
    ],
    placements: [
      { placementId: 'sk.js.prog', itemId: 'programming-foundations', groupId: 'js-foundations', order: 0 },
      { placementId: 'sk.js.git', itemId: 'git-collaboration', groupId: 'js-foundations', order: 1, importance: 'RECOMMENDED' },
      { placementId: 'sk.js.core', itemId: 'javascript-fundamentals', groupId: 'js-foundations', order: 2 },

      { placementId: 'sk.js.scope', itemId: 'js-scope-closures-oop', groupId: 'js-runtime-oop', order: 10 },
      { placementId: 'sk.js.web', itemId: 'web-platform-fundamentals', groupId: 'js-runtime-oop', order: 11 },

      { placementId: 'sk.js.async', itemId: 'js-async-dom-apis', groupId: 'js-async-browser', order: 20 },
      { placementId: 'sk.js.http', itemId: 'http-api-fundamentals', groupId: 'js-async-browser', order: 21 },
      { placementId: 'sk.js.test', itemId: 'software-testing', groupId: 'js-async-browser', order: 22 },
      { placementId: 'sk.js.ts', itemId: 'typescript-fundamentals', groupId: 'js-async-browser', order: 23, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.js.prog', 'sk.js.core', 'PREREQUISITE'],
      ['sk.js.core', 'sk.js.scope', 'PREREQUISITE'],
      ['sk.js.scope', 'sk.js.async', 'PREREQUISITE'],
      ['sk.js.async', 'sk.js.http', 'RECOMMENDED_BEFORE'],
      ['sk.js.async', 'sk.js.ts', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'typescript',
    groups: [
      { id: 'ts-foundations', title: 'Từ JavaScript sang Hệ thống Kiểu Tĩnh', order: 0 },
      { id: 'ts-advanced', title: 'Generics, Type Narrowing & Mapped Types', order: 1 },
      { id: 'ts-boundaries', title: 'TSConfig, Validation Ranh giới (Zod) & Thực chiến', order: 2 },
    ],
    placements: [
      { placementId: 'sk.ts.js', itemId: 'javascript-fundamentals', groupId: 'ts-foundations', order: 0 },
      { placementId: 'sk.ts.scope', itemId: 'js-scope-closures-oop', groupId: 'ts-foundations', order: 1 },
      { placementId: 'sk.ts.core', itemId: 'typescript-fundamentals', groupId: 'ts-foundations', order: 2 },

      { placementId: 'sk.ts.gen', itemId: 'ts-type-system-generics', groupId: 'ts-advanced', order: 10 },
      { placementId: 'sk.ts.zod', itemId: 'ts-tsconfig-zod-boundaries', groupId: 'ts-advanced', order: 11 },

      { placementId: 'sk.ts.node', itemId: 'nodejs-backend-fundamentals', groupId: 'ts-boundaries', order: 20, importance: 'RECOMMENDED' },
      { placementId: 'sk.ts.sec', itemId: 'frontend-state-security-build', groupId: 'ts-boundaries', order: 21 },
      { placementId: 'sk.ts.test', itemId: 'software-testing', groupId: 'ts-boundaries', order: 22 },
    ],
    relations: [
      ['sk.ts.js', 'sk.ts.core', 'PREREQUISITE'],
      ['sk.ts.core', 'sk.ts.gen', 'PREREQUISITE'],
      ['sk.ts.gen', 'sk.ts.zod', 'PREREQUISITE'],
      ['sk.ts.zod', 'sk.ts.sec', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'react',
    groups: [
      { id: 'react-core', title: 'Nền tảng JS/TS & Mô hình Component', order: 0 },
      { id: 'react-advanced', title: 'Hooks, Context, Routing & Server State', order: 1 },
      { id: 'react-ecosystem', title: 'Bảo mật Client, Hiệu năng & Next.js / Testing', order: 2 },
    ],
    placements: [
      { placementId: 'sk.react.js', itemId: 'javascript-fundamentals', groupId: 'react-core', order: 0 },
      { placementId: 'sk.react.ts', itemId: 'typescript-fundamentals', groupId: 'react-core', order: 1 },
      { placementId: 'sk.react.core', itemId: 'react-fundamentals', groupId: 'react-core', order: 2 },

      { placementId: 'sk.react.hooks', itemId: 'react-hooks-state-architecture', groupId: 'react-advanced', order: 10 },
      { placementId: 'sk.react.query', itemId: 'react-routing-tanstack-query', groupId: 'react-advanced', order: 11 },
      { placementId: 'sk.react.perf', itemId: 'frontend-performance-delivery', groupId: 'react-advanced', order: 12, importance: 'RECOMMENDED' },

      { placementId: 'sk.react.sec', itemId: 'frontend-state-security-build', groupId: 'react-ecosystem', order: 20 },
      { placementId: 'sk.react.e2e', itemId: 'e2e-testing-playwright', groupId: 'react-ecosystem', order: 21 },
      { placementId: 'sk.react.next', itemId: 'nextjs-app-router', groupId: 'react-ecosystem', order: 22, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.react.js', 'sk.react.core', 'PREREQUISITE'],
      ['sk.react.ts', 'sk.react.core', 'RECOMMENDED_BEFORE'],
      ['sk.react.core', 'sk.react.hooks', 'PREREQUISITE'],
      ['sk.react.hooks', 'sk.react.query', 'PREREQUISITE'],
      ['sk.react.core', 'sk.react.next', 'PREREQUISITE'],
      ['sk.react.hooks', 'sk.react.perf', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'nextjs',
    groups: [
      { id: 'next-prereqs', title: 'Nền tảng React & Quản lý State', order: 0 },
      { id: 'next-core', title: 'App Router, Rendering & Server Actions', order: 1 },
      { id: 'next-perf', title: 'Bảo mật, Hiệu năng & Kiểm thử E2E', order: 2 },
    ],
    placements: [
      { placementId: 'sk.next.react', itemId: 'react-fundamentals', groupId: 'next-prereqs', order: 0 },
      { placementId: 'sk.next.hooks', itemId: 'react-hooks-state-architecture', groupId: 'next-prereqs', order: 1 },

      { placementId: 'sk.next.core', itemId: 'nextjs-app-router', groupId: 'next-core', order: 10 },
      { placementId: 'sk.next.render', itemId: 'nextjs-rendering-strategies', groupId: 'next-core', order: 11 },
      { placementId: 'sk.next.sa', itemId: 'nextjs-server-actions-middleware', groupId: 'next-core', order: 12 },

      { placementId: 'sk.next.sec', itemId: 'frontend-state-security-build', groupId: 'next-perf', order: 20 },
      { placementId: 'sk.next.perf', itemId: 'frontend-performance-delivery', groupId: 'next-perf', order: 21 },
      { placementId: 'sk.next.e2e', itemId: 'e2e-testing-playwright', groupId: 'next-perf', order: 22 },
    ],
    relations: [
      ['sk.next.react', 'sk.next.core', 'PREREQUISITE'],
      ['sk.next.hooks', 'sk.next.core', 'RECOMMENDED_BEFORE'],
      ['sk.next.core', 'sk.next.render', 'PREREQUISITE'],
      ['sk.next.render', 'sk.next.sa', 'PREREQUISITE'],
      ['sk.next.render', 'sk.next.perf', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'html',
    groups: [
      { id: 'html-semantics', title: 'Nền tảng Web & Ngữ nghĩa HTML5', order: 0 },
      { id: 'html-forms', title: 'Forms, Validation, Media & SEO Metadata', order: 1 },
      { id: 'html-a11y', title: 'Trợ năng (WCAG), Bố cục & Kiểm thử E2E', order: 2 },
    ],
    placements: [
      { placementId: 'sk.html.plat', itemId: 'web-platform-fundamentals', groupId: 'html-semantics', order: 0 },
      { placementId: 'sk.html.core', itemId: 'html5-semantic-structure', groupId: 'html-semantics', order: 1 },

      { placementId: 'sk.html.forms', itemId: 'html-forms-media-seo', groupId: 'html-forms', order: 10 },

      { placementId: 'sk.html.a11y', itemId: 'web-accessibility-responsive', groupId: 'html-a11y', order: 20 },
      { placementId: 'sk.html.css', itemId: 'css-modern-layouts', groupId: 'html-a11y', order: 21, importance: 'RECOMMENDED' },
      { placementId: 'sk.html.perf', itemId: 'frontend-performance-delivery', groupId: 'html-a11y', order: 22 },
      { placementId: 'sk.html.e2e', itemId: 'e2e-testing-playwright', groupId: 'html-a11y', order: 23, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.html.plat', 'sk.html.core', 'PREREQUISITE'],
      ['sk.html.core', 'sk.html.forms', 'PREREQUISITE'],
      ['sk.html.forms', 'sk.html.a11y', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'css',
    groups: [
      { id: 'css-core', title: 'Nền tảng Web, Cascade & Box Model', order: 0 },
      { id: 'css-layouts', title: 'Bố cục Hiện đại Flexbox & Grid', order: 1 },
      { id: 'css-responsive', title: 'Responsive, Animations, Tokens & Utility CSS', order: 2 },
    ],
    placements: [
      { placementId: 'sk.css.plat', itemId: 'web-platform-fundamentals', groupId: 'css-core', order: 0 },
      { placementId: 'sk.css.box', itemId: 'css-cascade-box-model', groupId: 'css-core', order: 1 },

      { placementId: 'sk.css.layout', itemId: 'css-modern-layouts', groupId: 'css-layouts', order: 10 },

      { placementId: 'sk.css.resp', itemId: 'css-responsive-media', groupId: 'css-responsive', order: 20 },
      { placementId: 'sk.css.anim', itemId: 'css-animations-architecture', groupId: 'css-responsive', order: 21 },
      { placementId: 'sk.css.tw', itemId: 'tailwind-utility-first', groupId: 'css-responsive', order: 22, importance: 'RECOMMENDED' },
      { placementId: 'sk.css.a11y', itemId: 'web-accessibility-responsive', groupId: 'css-responsive', order: 23 },
    ],
    relations: [
      ['sk.css.plat', 'sk.css.box', 'PREREQUISITE'],
      ['sk.css.box', 'sk.css.layout', 'PREREQUISITE'],
      ['sk.css.layout', 'sk.css.resp', 'PREREQUISITE'],
      ['sk.css.resp', 'sk.css.anim', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'angular',
    groups: [
      { id: 'ng-prereqs', title: 'HTML Ngữ nghĩa & TypeScript Nâng cao', order: 0 },
      { id: 'ng-components', title: 'Standalone Components & Angular Signals', order: 1 },
      { id: 'ng-reactive', title: 'RxJS, Router, Reactive Forms & E2E Testing', order: 2 },
    ],
    placements: [
      { placementId: 'sk.ng.html', itemId: 'html5-semantic-structure', groupId: 'ng-prereqs', order: 0 },
      { placementId: 'sk.ng.ts', itemId: 'typescript-fundamentals', groupId: 'ng-prereqs', order: 1 },
      { placementId: 'sk.ng.ts-gen', itemId: 'ts-type-system-generics', groupId: 'ng-prereqs', order: 2 },

      { placementId: 'sk.ng.core', itemId: 'angular-architecture-signals', groupId: 'ng-components', order: 10 },

      { placementId: 'sk.ng.rxjs', itemId: 'angular-rxjs-services', groupId: 'ng-reactive', order: 20 },
      { placementId: 'sk.ng.forms', itemId: 'angular-routing-forms-testing', groupId: 'ng-reactive', order: 21 },
      { placementId: 'sk.ng.sec', itemId: 'frontend-state-security-build', groupId: 'ng-reactive', order: 22 },
      { placementId: 'sk.ng.e2e', itemId: 'e2e-testing-playwright', groupId: 'ng-reactive', order: 23 },
    ],
    relations: [
      ['sk.ng.ts', 'sk.ng.ts-gen', 'PREREQUISITE'],
      ['sk.ng.ts', 'sk.ng.core', 'PREREQUISITE'],
      ['sk.ng.core', 'sk.ng.rxjs', 'PREREQUISITE'],
      ['sk.ng.rxjs', 'sk.ng.forms', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'vue',
    groups: [
      { id: 'vue-prereqs', title: 'Nền tảng HTML, JavaScript & TypeScript', order: 0 },
      { id: 'vue-core', title: 'Hệ thống Phản ứng Vue 3 & Composition API', order: 1 },
      { id: 'vue-architecture', title: 'Vue Router, Pinia, Bảo mật & Hiệu năng', order: 2 },
    ],
    placements: [
      { placementId: 'sk.vue.html', itemId: 'html5-semantic-structure', groupId: 'vue-prereqs', order: 0 },
      { placementId: 'sk.vue.js', itemId: 'javascript-fundamentals', groupId: 'vue-prereqs', order: 1 },
      { placementId: 'sk.vue.ts', itemId: 'typescript-fundamentals', groupId: 'vue-prereqs', order: 2 },

      { placementId: 'sk.vue.core', itemId: 'vue-reactivity-composition', groupId: 'vue-core', order: 10 },

      { placementId: 'sk.vue.store', itemId: 'vue-router-pinia', groupId: 'vue-architecture', order: 20 },
      { placementId: 'sk.vue.sec', itemId: 'frontend-state-security-build', groupId: 'vue-architecture', order: 21 },
      { placementId: 'sk.vue.perf', itemId: 'frontend-performance-delivery', groupId: 'vue-architecture', order: 22 },
    ],
    relations: [
      ['sk.vue.js', 'sk.vue.core', 'PREREQUISITE'],
      ['sk.vue.core', 'sk.vue.store', 'PREREQUISITE'],
      ['sk.vue.store', 'sk.vue.perf', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'nodejs',
    groups: [
      { id: 'node-foundations', title: 'Event Loop, Runtime & Streams/Buffers', order: 0 },
      { id: 'node-api', title: 'HTTP APIs, Frameworks, Validation & Bảo mật', order: 1 },
      { id: 'node-testing-ops', title: 'Kiểm thử, Event Loop Profiling & Container', order: 2 },
    ],
    placements: [
      { placementId: 'sk.node.js', itemId: 'javascript-fundamentals', groupId: 'node-foundations', order: 0 },
      { placementId: 'sk.node.ts', itemId: 'typescript-fundamentals', groupId: 'node-foundations', order: 1 },
      { placementId: 'sk.node.core', itemId: 'nodejs-backend-fundamentals', groupId: 'node-foundations', order: 2 },
      { placementId: 'sk.node.streams', itemId: 'nodejs-streams-buffers', groupId: 'node-foundations', order: 3 },

      { placementId: 'sk.node.http', itemId: 'http-api-fundamentals', groupId: 'node-api', order: 10 },
      { placementId: 'sk.node.fw', itemId: 'nodejs-frameworks-databases', groupId: 'node-api', order: 11 },
      { placementId: 'sk.node.sec', itemId: 'backend-api-security', groupId: 'node-api', order: 12 },

      { placementId: 'sk.node.test', itemId: 'nodejs-testing-profiling', groupId: 'node-testing-ops', order: 20 },
      { placementId: 'sk.node.dk', itemId: 'docker', groupId: 'node-testing-ops', order: 21, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.node.js', 'sk.node.core', 'PREREQUISITE'],
      ['sk.node.core', 'sk.node.streams', 'PREREQUISITE'],
      ['sk.node.streams', 'sk.node.http', 'RECOMMENDED_BEFORE'],
      ['sk.node.http', 'sk.node.fw', 'PREREQUISITE'],
      ['sk.node.http', 'sk.node.sec', 'PREREQUISITE'],
      ['sk.node.fw', 'sk.node.test', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'python',
    groups: [
      { id: 'py-basics', title: 'Cú pháp, Cấu trúc Dữ liệu & Git', order: 0 },
      { id: 'py-modular', title: 'Packaging, Virtualenvs, OOP & Type Hints', order: 1 },
      { id: 'py-applied', title: 'Generators, Asyncio, Kiểm thử & Data Pipeline', order: 2 },
    ],
    placements: [
      { placementId: 'sk.py.prog', itemId: 'programming-foundations', groupId: 'py-basics', order: 0 },
      { placementId: 'sk.py.git', itemId: 'git-collaboration', groupId: 'py-basics', order: 1, importance: 'RECOMMENDED' },
      { placementId: 'sk.py.core', itemId: 'python-fundamentals', groupId: 'py-basics', order: 2 },

      { placementId: 'sk.py.pkg', itemId: 'python-packages-virtualenvs', groupId: 'py-modular', order: 10 },
      { placementId: 'sk.py.oop', itemId: 'python-oop-typing-pytest', groupId: 'py-modular', order: 11 },

      { placementId: 'sk.py.adv', itemId: 'python-advanced-paradigms', groupId: 'py-applied', order: 20, importance: 'RECOMMENDED' },
      { placementId: 'sk.py.async', itemId: 'python-asyncio-web-apis', groupId: 'py-applied', order: 21 },
      { placementId: 'sk.py.test', itemId: 'software-testing', groupId: 'py-applied', order: 22 },
      { placementId: 'sk.py.pandas', itemId: 'data-pandas-cleaning-features', groupId: 'py-applied', order: 23, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.py.prog', 'sk.py.core', 'PREREQUISITE'],
      ['sk.py.core', 'sk.py.pkg', 'PREREQUISITE'],
      ['sk.py.core', 'sk.py.oop', 'PREREQUISITE'],
      ['sk.py.core', 'sk.py.test', 'RECOMMENDED_BEFORE'],
      ['sk.py.core', 'sk.py.adv', 'RECOMMENDED_BEFORE'],
      ['sk.py.oop', 'sk.py.async', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'java',
    groups: [
      { id: 'foundation', title: 'Ngôn ngữ Java Core, Collections & I/O', order: 0 },
      { id: 'concurrency-jvm', title: 'Streams, Concurrency & Chẩn đoán JVM', order: 1 },
      { id: 'build-testing', title: 'Build Tools, JUnit 5 & Mockito Testing', order: 2 },
    ],
    placements: [
      { placementId: 'java-fundamentals', itemId: 'java-fundamentals', groupId: 'foundation', order: 0 },
      { placementId: 'sk.java.oop', itemId: 'java-oop-collections-generics', groupId: 'foundation', order: 1 },
      { placementId: 'java-io-streams', itemId: 'java-io-streams', groupId: 'foundation', order: 2 },

      { placementId: 'sk.java.streams', itemId: 'java-streams-functional', groupId: 'concurrency-jvm', order: 10 },
      { placementId: 'java-concurrency', itemId: 'java-concurrency', groupId: 'concurrency-jvm', order: 11 },
      { placementId: 'java-jvm-diagnostics', itemId: 'java-jvm-diagnostics', groupId: 'concurrency-jvm', order: 12 },

      { placementId: 'java-build-testing', itemId: 'java-build-testing', groupId: 'build-testing', order: 20 },
      { placementId: 'sk.java.junit', itemId: 'java-junit-mockito-testing', groupId: 'build-testing', order: 21 },
    ],
    relations: [
      ['java-fundamentals', 'sk.java.oop', 'PREREQUISITE'],
      ['java-fundamentals', 'java-io-streams', 'PREREQUISITE'],
      ['sk.java.oop', 'sk.java.streams', 'PREREQUISITE'],
      ['java-fundamentals', 'java-concurrency', 'PREREQUISITE'],
      ['java-fundamentals', 'java-build-testing', 'PREREQUISITE'],
      ['java-concurrency', 'java-jvm-diagnostics', 'RECOMMENDED_BEFORE'],
      ['java-build-testing', 'sk.java.junit', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'spring-boot',
    groups: [
      { id: 'foundation', title: 'Nền tảng DI/IoC & Spring Web MVC', order: 0 },
      { id: 'data-security', title: 'Dữ liệu JPA/Transactions & Bảo mật JWT', order: 1 },
      { id: 'testing-ops', title: 'Kiểm thử Tích hợp, Actuator & Vận hành', order: 2 },
    ],
    placements: [
      { placementId: 'spring-boot-foundations', itemId: 'spring-boot-foundations', groupId: 'foundation', order: 0 },
      { placementId: 'spring-boot-web', itemId: 'spring-boot-web', groupId: 'foundation', order: 1 },

      { placementId: 'spring-boot-persistence', itemId: 'spring-boot-persistence', groupId: 'data-security', order: 10 },
      { placementId: 'sk.sb.jpa', itemId: 'spring-data-jpa', groupId: 'data-security', order: 11 },
      { placementId: 'spring-boot-security', itemId: 'spring-boot-security', groupId: 'data-security', order: 12 },
      { placementId: 'sk.sb.jwt', itemId: 'spring-security-jwt', groupId: 'data-security', order: 13 },

      { placementId: 'spring-boot-testing', itemId: 'spring-boot-testing', groupId: 'testing-ops', order: 20 },
      { placementId: 'sk.sb.integ', itemId: 'integration-testing', groupId: 'testing-ops', order: 21 },
      { placementId: 'spring-boot-operations', itemId: 'spring-boot-operations', groupId: 'testing-ops', order: 22 },
    ],
    relations: [
      ['spring-boot-foundations', 'spring-boot-web', 'PREREQUISITE'],
      ['spring-boot-foundations', 'spring-boot-persistence', 'PREREQUISITE'],
      ['spring-boot-persistence', 'sk.sb.jpa', 'PREREQUISITE'],
      ['spring-boot-web', 'spring-boot-security', 'PREREQUISITE'],
      ['spring-boot-security', 'sk.sb.jwt', 'PREREQUISITE'],
      ['spring-boot-persistence', 'spring-boot-testing', 'PREREQUISITE'],
      ['spring-boot-testing', 'sk.sb.integ', 'RECOMMENDED_BEFORE'],
      ['spring-boot-testing', 'spring-boot-operations', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'sql',
    groups: [
      { id: 'foundation', title: 'Mô hình Quan hệ, DDL, Views & Schema Evolution', order: 0 },
      { id: 'querying-safety', title: 'Truy vấn Nâng cao & An toàn SQL', order: 1 },
      { id: 'transactions-perf', title: 'Giao dịch ACID & Indexing/Query Plans', order: 2 },
    ],
    placements: [
      { placementId: 'data-modeling-fundamentals', itemId: 'data-modeling-fundamentals', groupId: 'foundation', order: 0 },
      { placementId: 'sql', itemId: 'sql', groupId: 'foundation', order: 1 },
      { placementId: 'sk.sql.views', itemId: 'sql-views-constraints-triggers', groupId: 'foundation', order: 2 },
      { placementId: 'sql-schema-evolution', itemId: 'sql-schema-evolution', groupId: 'foundation', order: 3 },

      { placementId: 'sql-advanced-queries', itemId: 'sql-advanced-queries', groupId: 'querying-safety', order: 10 },
      { placementId: 'sql-safe-queries', itemId: 'sql-safe-queries', groupId: 'querying-safety', order: 11 },

      { placementId: 'sql-transactions', itemId: 'sql-transactions', groupId: 'transactions-perf', order: 20 },
      { placementId: 'sql-query-plans', itemId: 'sql-query-plans', groupId: 'transactions-perf', order: 21 },
    ],
    relations: [
      ['data-modeling-fundamentals', 'sql', 'PREREQUISITE'],
      ['sql', 'sk.sql.views', 'PREREQUISITE'],
      ['sql', 'sql-schema-evolution', 'PREREQUISITE'],
      ['sql', 'sql-advanced-queries', 'PREREQUISITE'],
      ['sql', 'sql-safe-queries', 'PREREQUISITE'],
      ['sql', 'sql-transactions', 'PREREQUISITE'],
      ['sql', 'sql-query-plans', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'git-github',
    groups: [
      { id: 'foundation', title: 'Snapshot Git, Phân nhánh & Khôi phục Lịch sử', order: 0 },
      { id: 'github-hygiene', title: 'Quy trình Pull Request GitHub & Vệ sinh Repo', order: 1 },
    ],
    placements: [
      { placementId: 'git-collaboration', itemId: 'git-collaboration', groupId: 'foundation', order: 0 },
      { placementId: 'sk.git.branching', itemId: 'git-branching-strategies', groupId: 'foundation', order: 1 },
      { placementId: 'git-recovery', itemId: 'git-recovery', groupId: 'foundation', order: 2 },

      { placementId: 'git-github-workflow', itemId: 'git-github-workflow', groupId: 'github-hygiene', order: 10 },
      { placementId: 'git-repository-hygiene', itemId: 'git-repository-hygiene', groupId: 'github-hygiene', order: 11 },
    ],
    relations: [
      ['git-collaboration', 'sk.git.branching', 'PREREQUISITE'],
      ['git-collaboration', 'git-recovery', 'PREREQUISITE'],
      ['git-collaboration', 'git-github-workflow', 'PREREQUISITE'],
      ['git-github-workflow', 'git-repository-hygiene', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'networking',
    groups: [
      { id: 'foundation', title: 'Giao thức TCP/IP, Subnets, Switching & NAT', order: 0 },
      { id: 'application-ops', title: 'DNS, TLS 1.3, Proxy & Chẩn đoán Linux Stack', order: 1 },
    ],
    placements: [
      { placementId: 'networking-fundamentals', itemId: 'networking-fundamentals', groupId: 'foundation', order: 0 },
      { placementId: 'network-addressing-routing', itemId: 'network-addressing-routing', groupId: 'foundation', order: 1 },
      { placementId: 'sk.net.sw-fw', itemId: 'networking-switching-nat-firewall', groupId: 'foundation', order: 2 },
      { placementId: 'sk.net.proto', itemId: 'network-protocols-core', groupId: 'foundation', order: 3 },

      { placementId: 'networking-dns-resolution', itemId: 'networking-dns-resolution', groupId: 'application-ops', order: 10 },
      { placementId: 'networking-tls-certificates', itemId: 'networking-tls-certificates', groupId: 'application-ops', order: 11 },
      { placementId: 'networking-intermediaries', itemId: 'networking-intermediaries', groupId: 'application-ops', order: 12 },
      { placementId: 'sk.net.linux-diag', itemId: 'linux-networking-tls-troubleshoot', groupId: 'application-ops', order: 13 },
    ],
    relations: [
      ['networking-fundamentals', 'network-addressing-routing', 'PREREQUISITE'],
      ['network-addressing-routing', 'sk.net.sw-fw', 'PREREQUISITE'],
      ['networking-fundamentals', 'networking-dns-resolution', 'PREREQUISITE'],
      ['networking-fundamentals', 'networking-tls-certificates', 'PREREQUISITE'],
      ['networking-dns-resolution', 'networking-tls-certificates', 'RECOMMENDED_BEFORE'],
      ['networking-tls-certificates', 'networking-intermediaries', 'RECOMMENDED_BEFORE'],
      ['networking-intermediaries', 'sk.net.linux-diag', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'postgresql',
    groups: [
      { id: 'pg-foundations', title: 'SQL, Ràng buộc, Views & Kiểu JSONB/FTS', order: 0 },
      { id: 'pg-query-tuning', title: 'Window/CTE, RLS & Chỉ mục EXPLAIN ANALYZE', order: 1 },
      { id: 'pg-internals', title: 'Transactions, MVCC, Autovacuum & PITR Backup', order: 2 },
    ],
    placements: [
      { placementId: 'sk.pg.sql', itemId: 'sql', groupId: 'pg-foundations', order: 0 },
      { placementId: 'sk.pg.views', itemId: 'sql-views-constraints-triggers', groupId: 'pg-foundations', order: 1 },
      { placementId: 'sk.pg.core', itemId: 'postgresql-advanced-types', groupId: 'pg-foundations', order: 2 },

      { placementId: 'sk.pg.win', itemId: 'postgresql-window-cte-security', groupId: 'pg-query-tuning', order: 10 },
      { placementId: 'sk.pg.idx', itemId: 'sql-indexing-query-plans', groupId: 'pg-query-tuning', order: 11 },

      { placementId: 'sk.pg.tx', itemId: 'sql-transactions', groupId: 'pg-internals', order: 20 },
      { placementId: 'sk.pg.mvcc', itemId: 'postgresql-mvcc-vacuum-backup', groupId: 'pg-internals', order: 21 },
    ],
    relations: [
      ['sk.pg.sql', 'sk.pg.views', 'PREREQUISITE'],
      ['sk.pg.sql', 'sk.pg.core', 'PREREQUISITE'],
      ['sk.pg.sql', 'sk.pg.win', 'PREREQUISITE'],
      ['sk.pg.core', 'sk.pg.idx', 'PREREQUISITE'],
      ['sk.pg.tx', 'sk.pg.mvcc', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'redis',
    groups: [
      { id: 'redis-structures', title: 'Cấu trúc In-Memory & Nền tảng Caching', order: 0 },
      { id: 'redis-patterns', title: 'Rate Limiting, Locks, Pub/Sub & Nhất quán', order: 1 },
      { id: 'redis-ops', title: 'Persistence (RDB/AOF), Eviction, Sentinel & Cluster', order: 2 },
    ],
    placements: [
      { placementId: 'sk.redis.prog', itemId: 'programming-foundations', groupId: 'redis-structures', order: 0 },
      { placementId: 'sk.redis.core', itemId: 'redis-data-structures', groupId: 'redis-structures', order: 1 },

      { placementId: 'sk.redis.rate', itemId: 'redis-rate-limiting-pubsub', groupId: 'redis-patterns', order: 10 },
      { placementId: 'sk.redis.cons', itemId: 'backend-cache-consistency', groupId: 'redis-patterns', order: 11 },

      { placementId: 'sk.redis.cache', itemId: 'load-balancing-caching', groupId: 'redis-ops', order: 20 },
      { placementId: 'sk.redis.clust', itemId: 'redis-persistence-cluster', groupId: 'redis-ops', order: 21 },
    ],
    relations: [
      ['sk.redis.prog', 'sk.redis.core', 'PREREQUISITE'],
      ['sk.redis.core', 'sk.redis.rate', 'PREREQUISITE'],
      ['sk.redis.core', 'sk.redis.cache', 'PREREQUISITE'],
      ['sk.redis.cache', 'sk.redis.clust', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'docker',
    groups: [
      { id: 'docker-core', title: 'Nền tảng Linux, Container Lifecycle & Dockerfile', order: 0 },
      { id: 'docker-images-net', title: 'Multi-Stage BuildKit, Networking & Volumes', order: 1 },
      { id: 'docker-compose-sec', title: 'Docker Compose & Bảo mật Container Image', order: 2 },
    ],
    placements: [
      { placementId: 'sk.dk.linux', itemId: 'linux-fundamentals', groupId: 'docker-core', order: 0 },
      { placementId: 'sk.dk.core', itemId: 'docker', groupId: 'docker-core', order: 1 },

      { placementId: 'sk.dk.build', itemId: 'docker-multistage-buildkit', groupId: 'docker-images-net', order: 10 },
      { placementId: 'sk.dk.net', itemId: 'docker-networking-volumes', groupId: 'docker-images-net', order: 11 },

      { placementId: 'sk.dk.comp', itemId: 'docker-compose-orchestration', groupId: 'docker-compose-sec', order: 20 },
      { placementId: 'sk.dk.sec', itemId: 'docker-security-best-practices', groupId: 'docker-compose-sec', order: 21 },
    ],
    relations: [
      ['sk.dk.linux', 'sk.dk.core', 'PREREQUISITE'],
      ['sk.dk.core', 'sk.dk.build', 'PREREQUISITE'],
      ['sk.dk.core', 'sk.dk.net', 'PREREQUISITE'],
      ['sk.dk.core', 'sk.dk.comp', 'PREREQUISITE'],
      ['sk.dk.comp', 'sk.dk.sec', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'kubernetes',
    groups: [
      { id: 'k8s-foundations', title: 'Container & Kiến trúc Cụm Kubernetes', order: 0 },
      { id: 'k8s-workloads', title: 'Workloads, Storage PVCs, Services & Ingress', order: 1 },
      { id: 'k8s-networking', title: 'RBAC, HPA/Helm, GitOps & Observability', order: 2 },
    ],
    placements: [
      { placementId: 'sk.k8s.dk', itemId: 'docker', groupId: 'k8s-foundations', order: 0 },
      { placementId: 'sk.k8s.dk-net', itemId: 'docker-networking-volumes', groupId: 'k8s-foundations', order: 1 },
      { placementId: 'sk.k8s.core', itemId: 'kubernetes-fundamentals', groupId: 'k8s-foundations', order: 2 },

      { placementId: 'sk.k8s.wl', itemId: 'k8s-workloads-storage', groupId: 'k8s-workloads', order: 10 },
      { placementId: 'sk.k8s.ing', itemId: 'kubernetes-networking-ingress', groupId: 'k8s-workloads', order: 11 },

      { placementId: 'sk.k8s.rbac', itemId: 'k8s-rbac-autoscaling-helm', groupId: 'k8s-networking', order: 20 },
      { placementId: 'sk.k8s.gitops', itemId: 'devops-gitops-deployment-strategies', groupId: 'k8s-networking', order: 21 },
      { placementId: 'sk.k8s.obs', itemId: 'observability-performance-fundamentals', groupId: 'k8s-networking', order: 22 },
    ],
    relations: [
      ['sk.k8s.dk', 'sk.k8s.core', 'PREREQUISITE'],
      ['sk.k8s.core', 'sk.k8s.wl', 'PREREQUISITE'],
      ['sk.k8s.wl', 'sk.k8s.ing', 'PREREQUISITE'],
      ['sk.k8s.ing', 'sk.k8s.rbac', 'PREREQUISITE'],
      ['sk.k8s.rbac', 'sk.k8s.gitops', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'aws',
    groups: [
      { id: 'aws-compute', title: 'Nguyên lý Cloud & Compute/Storage (EC2/S3/RDS)', order: 0 },
      { id: 'aws-network-sec', title: 'Mạng VPC, Phân quyền IAM, KMS & Serverless', order: 1 },
      { id: 'aws-ops', title: 'IaC Terraform, Multi-AZ DR, FinOps & Giám sát', order: 2 },
    ],
    placements: [
      { placementId: 'sk.aws.cloud', itemId: 'cloud-fundamentals', groupId: 'aws-compute', order: 0 },
      { placementId: 'sk.aws.core', itemId: 'aws-compute-storage', groupId: 'aws-compute', order: 1 },

      { placementId: 'sk.aws.vpc', itemId: 'aws-networking-vpc', groupId: 'aws-network-sec', order: 10 },
      { placementId: 'sk.aws.iam', itemId: 'aws-iam-kms-governance', groupId: 'aws-network-sec', order: 11 },
      { placementId: 'sk.aws.sv', itemId: 'aws-serverless-monitoring', groupId: 'aws-network-sec', order: 12 },

      { placementId: 'sk.aws.tf', itemId: 'terraform-hcl-state', groupId: 'aws-ops', order: 20 },
      { placementId: 'sk.aws.dr', itemId: 'cloud-iam-cost-disaster-recovery', groupId: 'aws-ops', order: 21 },
      { placementId: 'sk.aws.obs', itemId: 'observability-performance-fundamentals', groupId: 'aws-ops', order: 22 },
    ],
    relations: [
      ['sk.aws.cloud', 'sk.aws.core', 'PREREQUISITE'],
      ['sk.aws.core', 'sk.aws.vpc', 'PREREQUISITE'],
      ['sk.aws.vpc', 'sk.aws.iam', 'PREREQUISITE'],
      ['sk.aws.iam', 'sk.aws.sv', 'RECOMMENDED_BEFORE'],
      ['sk.aws.vpc', 'sk.aws.tf', 'RECOMMENDED_BEFORE'],
      ['sk.aws.tf', 'sk.aws.dr', 'RECOMMENDED_BEFORE'],
    ],
  },

  {
    slug: 'linux',
    groups: [
      { id: 'linux-shell', title: 'Hệ thống Tập tin, Tiến trình & Bash Scripting', order: 0 },
      { id: 'linux-services', title: 'Quản trị Dịch vụ, Mạng & TLS Diagnostics', order: 1 },
      { id: 'linux-ops', title: 'Storage/Journald Performance & Container Runtime', order: 2 },
    ],
    placements: [
      { placementId: 'sk.ln.core', itemId: 'linux-fundamentals', groupId: 'linux-shell', order: 0 },
      { placementId: 'sk.ln.bash', itemId: 'bash-scripting-core', groupId: 'linux-shell', order: 1 },

      { placementId: 'sk.ln.admin', itemId: 'linux-system-administration', groupId: 'linux-services', order: 10 },
      { placementId: 'sk.ln.net', itemId: 'networking-fundamentals', groupId: 'linux-services', order: 11 },
      { placementId: 'sk.ln.net-diag', itemId: 'linux-networking-tls-troubleshoot', groupId: 'linux-services', order: 12 },

      { placementId: 'sk.ln.store', itemId: 'linux-storage-journald-perf', groupId: 'linux-ops', order: 20 },
      { placementId: 'sk.ln.dk', itemId: 'docker', groupId: 'linux-ops', order: 21, importance: 'RECOMMENDED' },
    ],
    relations: [
      ['sk.ln.core', 'sk.ln.bash', 'PREREQUISITE'],
      ['sk.ln.core', 'sk.ln.admin', 'PREREQUISITE'],
      ['sk.ln.admin', 'sk.ln.net-diag', 'RECOMMENDED_BEFORE'],
      ['sk.ln.admin', 'sk.ln.store', 'PREREQUISITE'],
    ],
  },

  {
    slug: 'system-design',
    groups: [
      { id: 'sd-principles', title: 'Nguyên lý Định lượng, CAP/PACELC & Load Balancing', order: 0 },
      { id: 'sd-traffic', title: 'Caching, Indexing & Sharding/Scalability Patterns', order: 1 },
      { id: 'sd-resilience', title: 'Microservices, Event-Driven & Lỗi Phân tán', order: 2 },
    ],
    placements: [
      { placementId: 'sk.sd.core', itemId: 'system-design-principles', groupId: 'sd-principles', order: 0 },
      { placementId: 'sk.sd.traffic', itemId: 'load-balancing-caching', groupId: 'sd-principles', order: 1 },

      { placementId: 'sk.sd.redis', itemId: 'redis-data-structures', groupId: 'sd-traffic', order: 10 },
      { placementId: 'sk.sd.sql', itemId: 'sql-indexing-query-plans', groupId: 'sd-traffic', order: 11 },
      { placementId: 'sk.sd.scale', itemId: 'system-design-scalability-patterns', groupId: 'sd-traffic', order: 12 },

      { placementId: 'sk.sd.ms', itemId: 'microservices-architecture', groupId: 'sd-resilience', order: 20 },
      { placementId: 'sk.sd.eda', itemId: 'event-driven-architecture', groupId: 'sd-resilience', order: 21 },
      { placementId: 'sk.sd.resil', itemId: 'backend-distributed-failures', groupId: 'sd-resilience', order: 22 },
    ],
    relations: [
      ['sk.sd.core', 'sk.sd.traffic', 'PREREQUISITE'],
      ['sk.sd.traffic', 'sk.sd.scale', 'PREREQUISITE'],
      ['sk.sd.scale', 'sk.sd.ms', 'RECOMMENDED_BEFORE'],
      ['sk.sd.ms', 'sk.sd.eda', 'PREREQUISITE'],
      ['sk.sd.eda', 'sk.sd.resil', 'PREREQUISITE'],
    ],
  },
];
