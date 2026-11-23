
import {
  Badge,
  Button,
  Card,
  Divider,
  Field,
  Input,
  Panel,
  Select,
  Textarea,
} from "./components";

export default function DesignSystemShowcase() {
  return (
    <main className="na-component" style={{ padding: "24px" }}>
      <header style={{ marginBottom: "32px" }}>
        <Badge variant="neutral">Internal preview</Badge>

        <h1
          style={{
            fontFamily: "var(--na-font-heading)",
            color: "var(--na-colour-heading)",
          }}
        >
          Design System
        </h1>

        <p>
          The shared visual foundations of The Nightjar Archive.
        </p>
      </header>

      <section style={{ marginBottom: "32px" }}>
        <h2>Buttons</h2>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="text">Text button</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <Divider />

      <section style={{ marginBlock: "32px" }}>
        <h2>Badges</h2>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <Badge>Default</Badge>
          <Badge variant="success">Published</Badge>
          <Badge variant="warning">Draft</Badge>
          <Badge variant="danger">Attention</Badge>
          <Badge variant="neutral">Archived</Badge>
        </div>
      </section>

      <Divider />

      <section style={{ marginBlock: "32px" }}>
        <h2>Cards and panels</h2>

        <Card
          title="Specimen No. 001"
          footer={<Button variant="outline">View specimen</Button>}
        >
          <p>
            A demonstration of the archive's reusable card component.
          </p>
        </Card>

        <div style={{ marginTop: "16px" }}>
          <Panel>
            <strong>Botanical note</strong>
            <p>
              Panels provide a quieter surface for grouped information.
            </p>
          </Panel>
        </div>
      </section>

      <Divider />

      <section style={{ marginBlock: "32px" }}>
        <h2>Form controls</h2>

        <div
          style={{
            display: "grid",
            gap: "18px",
            maxWidth: "420px",
          }}
        >
          <Field label="Display name" htmlFor="showcase-name">
            <Input
              id="showcase-name"
              placeholder="Enter a display name"
            />
          </Field>

          <Field label="Content type" htmlFor="showcase-type">
            <Select id="showcase-type" defaultValue="character">
              <option value="character">Character</option>
              <option value="universe">Universe</option>
              <option value="literature">Literature</option>
            </Select>
          </Field>

          <Field
            label="Description"
            htmlFor="showcase-description"
            hint="A short description of this entry."
          >
            <Textarea
              id="showcase-description"
              placeholder="Write something..."
            />
          </Field>

          <Button>Save example</Button>
        </div>
      </section>
    </main>
  );
}
