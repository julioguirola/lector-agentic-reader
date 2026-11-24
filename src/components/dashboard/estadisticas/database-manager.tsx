"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProcessingStream } from "@/components/dashboard/processing-stream";
import {
  deleteDatabase,
  getChatForDatabase,
  listDatabases,
} from "@/app/dashboard/estadisticas/actions";

type DatabaseSummary = {
  id: string;
  name: string | null;
  connectedAt: Date;
};

type DatabaseSelection = {
  databaseId: string;
  databaseName: string | null;
  chatId: string | null;
};

export function DatabaseManager({
  onDatabaseSelect,
}: {
  onDatabaseSelect?: (selection: DatabaseSelection) => void;
}) {
  const [databases, setDatabases] = useState<DatabaseSummary[]>([]);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("5432");
  const [database, setDatabase] = useState("");
  const [name, setName] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingKey, setProcessingKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Si el stream de conexión nunca termina (servidor que no cierra el SSE,
  // timeout de red, etc.), isProcessing quedaría atascado en true y el botón
  // se quedaría deshabilitado para siempre. Este watchdog lo resetea tras un
  // tiempo razonable para que el usuario pueda reintentar.
  const WATCHDOG_MS = 300_000; // 5 minutos

  function clearWatchdog() {
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }

  function resetProcessing() {
    clearWatchdog();
    setIsProcessing(false);
  }

  function startWatchdog() {
    clearWatchdog();
    watchdogRef.current = setTimeout(() => {
      setError("La conexión tardó demasiado. Inténtalo de nuevo.");
      resetProcessing();
    }, WATCHDOG_MS);
  }

  useEffect(() => {
    loadDatabases();
    return () => clearWatchdog();
  }, []);

  async function loadDatabases() {
    const result = await listDatabases();
    if (result.error) {
      setError(result.error);
    } else {
      setDatabases(result.databases || []);
    }
  }

  function buildConnectionUrl(): string {
    return `postgresql://${user}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
  }

  async function handleConnect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setWarning(null);

    if (!user.trim() || !host.trim() || !database.trim()) {
      setError("User, host and database are required.");
      return;
    }

    setIsProcessing(true);
    setProcessingKey((key) => key + 1);
    startWatchdog();
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Are you sure you want to remove this database?")) {
      return;
    }
    const result = await deleteDatabase(id);
    if (result.error) {
      setError(result.error);
    } else {
      await loadDatabases();
    }
  }

  async function handleSelect(id: string, name: string | null) {
    if (!onDatabaseSelect) return;
    const result = await getChatForDatabase(id);
    const chatId = result.chatId ?? null;
    onDatabaseSelect({ databaseId: id, databaseName: name, chatId });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Connect a database</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleConnect} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="db-user">User</Label>
                <Input
                  id="db-user"
                  type="text"
                  placeholder="dbuser"
                  value={user}
                  onChange={(event) => setUser(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="db-password">Password</Label>
                <Input
                  id="db-password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="db-host">Host</Label>
                <Input
                  id="db-host"
                  type="text"
                  placeholder="localhost"
                  value={host}
                  onChange={(event) => setHost(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="db-port">Port</Label>
                <Input
                  id="db-port"
                  type="number"
                  placeholder="5432"
                  value={port}
                  onChange={(event) => setPort(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="db-name">Database</Label>
                <Input
                  id="db-name"
                  type="text"
                  placeholder="mydb"
                  value={database}
                  onChange={(event) => setDatabase(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="db-nickname">Nickname (optional)</Label>
                <Input
                  id="db-nickname"
                  type="text"
                  placeholder="My production database"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={isProcessing}
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={
                isProcessing ||
                !user.trim() ||
                !host.trim() ||
                !database.trim()
              }
              className="w-full"
            >
              {isProcessing ? "Connecting..." : "Connect database"}
            </Button>
          </form>

          {isProcessing && (
            <>
              <Button
                type="button"
                onClick={() => {
                  resetProcessing();
                  setProcessingKey((key) => key + 1);
                }}
                variant="outline"
                size="sm"
                className="w-full"
              >
                Cancelar
              </Button>
              <ProcessingStream
                key={processingKey}
                actionUrl="/api/database-processing"
                buildFormData={() => {
                  const formData = new FormData();
                  formData.append("url", buildConnectionUrl());
                  formData.append("name", name);
                  return formData;
                }}
                title="Processing database connection"
                onComplete={(result) => {
                  resetProcessing();

                  if (result == null) {
                    setError("The connection ended unexpectedly. Please try again.");
                    setProcessingKey((key) => key + 1);
                    return;
                  }

                const descriptionProcessed =
                  result &&
                  typeof result === "object" &&
                  "descriptionProcessed" in result
                    ? (result as { descriptionProcessed: boolean })
                        .descriptionProcessed
                    : false;

                setSuccess("Database connected successfully.");
                if (!descriptionProcessed) {
                  setWarning(
                    "Database connected, but the structure description could not be processed automatically. You can still query it, but semantic search over the schema may be limited until the description is generated.",
                  );
                }
                setUser("");
                setPassword("");
                setHost("");
                setPort("5432");
                setDatabase("");
                setName("");
                loadDatabases();
              }}
              onError={(message) => {
                resetProcessing();
                setError(message);
                setProcessingKey((key) => key + 1);
              }}
            />
            </>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}
          {success && <p className="text-xs text-foreground">{success}</p>}
          {warning && <p className="text-xs text-warning-foreground">{warning}</p>}
        </CardContent>
      </Card>

      {databases.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your databases</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {databases.map((db) => (
              <div
                key={db.id}
                className="flex items-center justify-between gap-2 p-3 border rounded-md hover:bg-muted cursor-pointer transition-colors"
                onClick={() => handleSelect(db.id, db.name || null)}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm text-foreground truncate">
                    {db.name || "Unnamed database"}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    Connected {new Date(db.connectedAt).toLocaleDateString()}
                  </div>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleDelete(db.id);
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
