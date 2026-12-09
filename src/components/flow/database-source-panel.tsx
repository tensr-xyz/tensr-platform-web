'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { importSqlSource, sqlProblem, type SqlDialectId } from '@/lib/data-sources';
import type { PlatformPullResult } from '@/lib/survey-connectors';
import './database-source-panel.css';

const DIALECTS: Array<{ id: SqlDialectId; label: string }> = [
  { id: 'postgres', label: 'Postgres' },
  { id: 'mysql', label: 'MySQL' },
  { id: 'sqlserver', label: 'SQL Server' },
  { id: 'snowflake', label: 'Snowflake' },
];

/** Add data → Database / Snowflake (Paper TEN-160 · Add data · database). */
export function DatabaseSourcePanel({
  onImported,
  onCancel,
}: {
  onImported: (result: PlatformPullResult) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [dialect, setDialect] = useState<SqlDialectId>('postgres');
  const [host, setHost] = useState('');
  const [account, setAccount] = useState('');
  const [port, setPort] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [schema, setSchema] = useState('');
  const [query, setQuery] = useState('');
  const [table, setTable] = useState('');
  const [name, setName] = useState('');
  const [refreshHours, setRefreshHours] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    const problem = sqlProblem({
      dialect,
      host,
      account,
      user,
      password,
      database,
      query,
      table,
    });
    if (problem) {
      setError(problem);
      return;
    }
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to add data.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const credentials: Record<string, string> = {
        user,
        password,
        database,
      };
      if (dialect === 'snowflake') {
        credentials.account = account;
        if (warehouse.trim()) credentials.warehouse = warehouse.trim();
        if (schema.trim()) credentials.schema = schema.trim();
      } else {
        credentials.host = host;
        if (port.trim()) credentials.port = port.trim();
      }
      const result = await importSqlSource(token, {
        dialect,
        credentials,
        query: query.trim() || undefined,
        table: table.trim() || undefined,
        name: name.trim() || undefined,
        refreshHours: Math.max(0, Number(refreshHours) || 0),
      });
      await onImported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The query did not come in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sources-surveys database-source-panel">
      <strong>Database / Snowflake</strong>
      <span className="flow-muted">
        Connection details are stored encrypted. A query or table becomes a data set. Set refresh
        hours to pull again on a schedule, or leave 0 and refresh on demand from Sources.
      </span>
      <div className="database-dialects" role="group" aria-label="Database type">
        {DIALECTS.map(row => (
          <Button
            key={row.id}
            type="button"
            className="flow-btn"
            data-active={dialect === row.id}
            aria-pressed={dialect === row.id}
            onClick={() => setDialect(row.id)}
          >
            {row.label}
          </Button>
        ))}
      </div>
      <Input
        value={name}
        onChange={event => setName(event.target.value)}
        aria-label="Name for this data"
        placeholder="Name (optional)"
      />
      {dialect === 'snowflake' ? (
        <Input
          value={account}
          onChange={event => setAccount(event.target.value)}
          aria-label="Snowflake account"
          placeholder="Account (xy12345.eu-west-1)"
          autoComplete="off"
        />
      ) : (
        <div className="database-host-row">
          <Input
            value={host}
            onChange={event => setHost(event.target.value)}
            aria-label="Host"
            placeholder="Host"
            autoComplete="off"
          />
          <Input
            value={port}
            onChange={event => setPort(event.target.value)}
            aria-label="Port"
            placeholder="Port"
            autoComplete="off"
          />
        </div>
      )}
      <Input
        value={user}
        onChange={event => setUser(event.target.value)}
        aria-label="User"
        placeholder="User"
        autoComplete="off"
      />
      <Input
        type="password"
        value={password}
        onChange={event => setPassword(event.target.value)}
        aria-label="Password"
        placeholder="Password"
        autoComplete="off"
      />
      <Input
        value={database}
        onChange={event => setDatabase(event.target.value)}
        aria-label="Database"
        placeholder="Database"
        autoComplete="off"
      />
      {dialect === 'snowflake' ? (
        <>
          <Input
            value={warehouse}
            onChange={event => setWarehouse(event.target.value)}
            aria-label="Warehouse"
            placeholder="Warehouse (optional)"
          />
          <Input
            value={schema}
            onChange={event => setSchema(event.target.value)}
            aria-label="Schema"
            placeholder="Schema (optional)"
          />
        </>
      ) : null}
      <Textarea
        value={query}
        onChange={event => setQuery(event.target.value)}
        aria-label="SQL query"
        placeholder="SELECT …"
        rows={4}
      />
      <Input
        value={table}
        onChange={event => setTable(event.target.value)}
        aria-label="Or table name"
        placeholder="Or a table name instead of a query"
      />
      <Input
        value={refreshHours}
        onChange={event => setRefreshHours(event.target.value)}
        aria-label="Refresh every N hours"
        placeholder="Refresh every N hours (0 = on demand only)"
        inputMode="numeric"
      />
      <div className="flow-row sources-connect-actions">
        <Button className="flow-btn" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="flow-btn primary"
          type="button"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy ? 'Adding…' : 'Import query'}
        </Button>
      </div>
      {error ? (
        <p className="flow-muted" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
