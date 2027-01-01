import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { Activity } from 'lucide-react';
import {
  BvButton,
  BvCard,
  BvListItem,
  BvMetric,
  BvModuleFrame,
  BvSection,
  BvSurfaceGrid,
} from './index';

test('all routed modules expose one stable global presentation boundary', () => {
  const markup = renderToStaticMarkup(
    <BvModuleFrame moduleId="career" aria-label="Career module">
      <BvCard variant="feature" density="spacious">
        <BvSection surface={false} icon={Activity} title="Career progression">
          <BvMetric label="Experience" value="100 XP" icon={Activity} />
          <BvListItem icon={Activity} label="Junior Employee" description="Level 1" />
        </BvSection>
      </BvCard>
    </BvModuleFrame>
  );

  assert.match(markup, /data-bv-module-root="true"/);
  assert.match(markup, /data-bv-module-id="career"/);
  assert.match(markup, /data-bv-card="true"/);
  assert.match(markup, /bv-surface--feature/);
  assert.match(markup, /bv-section__icon/);
  assert.match(markup, /data-bv-metric/);
  assert.match(markup, /data-bv-list-item="true"/);
});

test('surface grid retains responsive column and spacing contracts', () => {
  const markup = renderToStaticMarkup(
    <BvSurfaceGrid columns={3} gap="tight">
      <BvCard>One</BvCard>
      <BvCard>Two</BvCard>
    </BvSurfaceGrid>
  );

  assert.match(markup, /data-bv-surface-grid="true"/);
  assert.match(markup, /data-columns="3"/);
  assert.match(markup, /data-gap="tight"/);
});

test('canonical BvButton keeps native button semantics and shared visual tokens', () => {
  const markup = renderToStaticMarkup(
    <BvButton variant="outline" size="lg" disabled>
      Save changes
    </BvButton>
  );

  assert.match(markup, /type="button"/);
  assert.match(markup, /data-bv-control="button"/);
  assert.match(markup, /data-bv-size="lg"/);
  assert.match(markup, /data-bv-variant="outline"/);
  assert.match(markup, /class="[^"]*bv-button/);
  assert.match(markup, /disabled=""/);
});
