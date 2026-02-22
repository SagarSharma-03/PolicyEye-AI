import express from "express";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import unzipper from "unzipper";
import { Readable } from "stream";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("policylens.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS policies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    policy_id INTEGER,
    rule_id_str TEXT,
    policy_type TEXT,
    description TEXT,
    condition TEXT,
    threshold TEXT,
    action TEXT,
    severity TEXT,
    FOREIGN KEY(policy_id) REFERENCES policies(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id TEXT UNIQUE,
    amount REAL,
    timestamp DATETIME,
    origin_account TEXT,
    destination_account TEXT,
    transaction_type TEXT,
    is_laundering INTEGER
  );

  CREATE TABLE IF NOT EXISTS violations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id TEXT,
    rule_id INTEGER,
    explanation TEXT,
    severity TEXT,
    review_status TEXT DEFAULT 'Needs Human Review',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(rule_id) REFERENCES rules(id)
  );
`);

// Seed some sample transactions if empty
const rowCount = db.prepare("SELECT COUNT(*) as count FROM transactions").get() as { count: number };
if (rowCount.count === 0) {
  const insertTx = db.prepare(`
    INSERT INTO transactions (transaction_id, amount, timestamp, origin_account, destination_account, transaction_type, is_laundering)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const samples = [
    ["TX1001", 12500.00, "2024-02-20 10:00:00", "ACC_A", "ACC_B", "WIRE", 0],
    ["TX1002", 800.00, "2024-02-20 11:30:00", "ACC_C", "ACC_D", "CASH", 0],
    ["TX1003", 55000.00, "2024-02-20 14:15:00", "ACC_E", "ACC_F", "TRANSFER", 1],
    ["TX1004", 9500.00, "2024-02-21 09:00:00", "ACC_G", "ACC_H", "WIRE", 0],
    ["TX1005", 25000.00, "2024-02-21 13:45:00", "ACC_I", "ACC_J", "TRANSFER", 0],
    ["TX1006", 150.00, "2024-02-21 15:20:00", "ACC_K", "ACC_L", "CASH", 0],
    ["TX1007", 100000.00, "2024-02-22 08:10:00", "ACC_M", "ACC_N", "WIRE", 1],
    ["TX1008", 4500.00, "2024-02-22 10:30:00", "ACC_O", "ACC_P", "TRANSFER", 0],
    ["TX1009", 11000.00, "2024-02-22 16:50:00", "ACC_Q", "ACC_R", "WIRE", 0],
    ["TX1010", 3200.00, "2024-02-23 11:00:00", "ACC_S", "ACC_T", "CASH", 0],
  ];

  for (const s of samples) {
    insertTx.run(...s);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

  // API Routes
  app.get("/api/dashboard", (req, res) => {
    const totalTx = db.prepare("SELECT COUNT(*) as count FROM transactions").get() as { count: number };
    const totalViolations = db.prepare("SELECT COUNT(*) as count FROM violations").get() as { count: number };
    const severityStats = db.prepare("SELECT severity, COUNT(*) as count FROM violations GROUP BY severity").all();
    const policyStats = db.prepare(`
      SELECT r.policy_type, COUNT(*) as count 
      FROM violations v 
      JOIN rules r ON v.rule_id = r.id 
      GROUP BY r.policy_type
    `).all();

    res.json({
      totalTransactions: totalTx.count,
      totalViolations: totalViolations.count,
      severityStats,
      policyStats
    });
  });

  app.get("/api/violations", (req, res) => {
    const violations = db.prepare(`
      SELECT v.*, r.rule_id_str, r.policy_type, r.description as rule_desc
      FROM violations v
      JOIN rules r ON v.rule_id = r.id
      ORDER BY v.created_at DESC
    `).all();
    res.json(violations);
  });

  app.post("/api/upload-transactions", (req, res) => {
    const { transactions } = req.body;
    
    try {
      const deleteTx = db.prepare("DELETE FROM transactions");
      const insertTx = db.prepare(`
        INSERT INTO transactions (transaction_id, amount, timestamp, origin_account, destination_account, transaction_type, is_laundering)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const transaction = db.transaction((txs) => {
        deleteTx.run();
        for (const tx of txs) {
          insertTx.run(
            tx.transaction_id || tx.id || `TX${Math.random().toString(36).substr(2, 9)}`,
            tx.amount || 0,
            tx.timestamp || new Date().toISOString(),
            tx.origin_account || tx.origin || 'UNKNOWN',
            tx.destination_account || tx.destination || 'UNKNOWN',
            tx.transaction_type || tx.type || 'OTHER',
            tx.is_laundering || 0
          );
        }
      });

      transaction(transactions);
      res.json({ success: true, count: transactions.length });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to upload transactions" });
    }
  });

  app.post("/api/seed-ibm-aml", (req, res) => {
    try {
      const deleteTx = db.prepare("DELETE FROM transactions");
      const insertTx = db.prepare(`
        INSERT INTO transactions (transaction_id, amount, timestamp, origin_account, destination_account, transaction_type, is_laundering)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const samples = [
        ["IBM_TX_001", 15000.50, "2024-02-21 09:00:00", "C100234", "C998211", "WIRE", 1],
        ["IBM_TX_002", 450.00, "2024-02-21 09:15:00", "C554321", "C112233", "CASH", 0],
        ["IBM_TX_003", 9800.00, "2024-02-21 10:30:00", "C887766", "C554321", "TRANSFER", 0],
        ["IBM_TX_004", 120000.00, "2024-02-21 11:45:00", "C112233", "C998211", "WIRE", 1],
        ["IBM_TX_005", 25.00, "2024-02-21 12:00:00", "C443322", "C556677", "CASH", 0],
        ["IBM_TX_006", 8500.00, "2024-02-21 14:20:00", "C998211", "C887766", "TRANSFER", 0],
        ["IBM_TX_007", 11000.00, "2024-02-21 15:50:00", "C556677", "C100234", "WIRE", 0],
        ["IBM_TX_008", 3200.00, "2024-02-21 16:10:00", "C100234", "C443322", "CASH", 0],
        ["IBM_TX_009", 55000.00, "2024-02-22 08:00:00", "C887766", "C112233", "TRANSFER", 1],
        ["IBM_TX_010", 750.00, "2024-02-22 09:30:00", "C554321", "C556677", "CASH", 0],
      ];

      const transaction = db.transaction((data) => {
        deleteTx.run();
        for (const s of data) {
          insertTx.run(...s);
        }
      });

      transaction(samples);
      res.json({ success: true, count: samples.length });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to seed IBM AML sample" });
    }
  });

  app.post("/api/fetch-url", async (req, res) => {
    const { url } = req.body;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch URL");
      const text = await response.text();
      res.json({ text });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to fetch data from URL" });
    }
  });

  app.post("/api/upload-policy", async (req, res) => {
    const { name, text } = req.body;
    
    try {
      // Agent 1: Policy Reader Agent
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `You are the Policy Reader Agent. Extract enforceable, actionable rules from the following policy text. 
        Ignore definitions and background. Classify each rule as AML Compliance, Business Rule, or Risk Policy.
        
        Policy Text:
        ${text}`,
        config: {
          systemInstruction: "Extract atomic, enforceable rules from policy documents.",
        }
      });

      const extractedRules = response.text;
      
      const policyId = db.prepare("INSERT INTO policies (name, content) VALUES (?, ?)").run(name, text).lastInsertRowid;

      // Agent 2: Rule Structuring Agent
      const structuredResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `You are the Rule Structuring Agent. Convert the following extracted rules into a structured JSON format.
        
        Extracted Rules:
        ${extractedRules}
        
        Format each rule as:
        {
          "rule_id": "string",
          "policy_type": "AML Compliance | Business Rule | Risk Policy",
          "description": "string",
          "condition": "string",
          "threshold": "string",
          "action": "string",
          "severity": "Low | Medium | High"
        }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rule_id: { type: Type.STRING },
                policy_type: { type: Type.STRING },
                description: { type: Type.STRING },
                condition: { type: Type.STRING },
                threshold: { type: Type.STRING },
                action: { type: Type.STRING },
                severity: { type: Type.STRING },
              },
              required: ["rule_id", "policy_type", "description", "condition", "threshold", "action", "severity"]
            }
          }
        }
      });

      const rules = JSON.parse(structuredResponse.text);
      const insertRule = db.prepare(`
        INSERT INTO rules (policy_id, rule_id_str, policy_type, description, condition, threshold, action, severity)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const rule of rules) {
        insertRule.run(
          policyId,
          rule.rule_id,
          rule.policy_type,
          rule.description,
          rule.condition,
          rule.threshold,
          rule.action,
          rule.severity
        );
      }

      res.json({ success: true, policyId, rules });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to process policy" });
    }
  });

  app.post("/api/scan-transactions", async (req, res) => {
    try {
      const transactions = db.prepare("SELECT * FROM transactions").all();
      const rules = db.prepare("SELECT * FROM rules").all();

      if (rules.length === 0) {
        return res.status(400).json({ error: "No rules found. Please upload a policy first." });
      }

      // Agent 3 & 4: Data Scanner & Explanation Agent
      // We'll process in batches to simulate analysis
      const scanResults = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `You are the Data Scanner and Explanation Agent. 
        Apply these structured rules to the transaction dataset.
        Detect violations and provide clear, human-readable explanations.
        
        Rules:
        ${JSON.stringify(rules)}
        
        Transactions:
        ${JSON.stringify(transactions)}
        
        Output a list of violations in JSON format:
        {
          "violations": [
            {
              "transaction_id": "string",
              "rule_db_id": number,
              "explanation": "string",
              "severity": "Low | Medium | High"
            }
          ]
        }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              violations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    transaction_id: { type: Type.STRING },
                    rule_db_id: { type: Type.NUMBER },
                    explanation: { type: Type.STRING },
                    severity: { type: Type.STRING },
                  },
                  required: ["transaction_id", "rule_db_id", "explanation", "severity"]
                }
              }
            }
          }
        }
      });

      const { violations } = JSON.parse(scanResults.text);
      const insertViolation = db.prepare(`
        INSERT INTO violations (transaction_id, rule_id, explanation, severity, review_status)
        VALUES (?, ?, ?, ?, ?)
      `);

      for (const v of violations) {
        // Check if violation already exists to avoid duplicates in simulation
        const exists = db.prepare("SELECT id FROM violations WHERE transaction_id = ? AND rule_id = ?").get(v.transaction_id, v.rule_db_id);
        if (!exists) {
          const status = v.severity === 'High' ? 'Needs Human Review' : 'Auto-Approved';
          insertViolation.run(v.transaction_id, v.rule_db_id, v.explanation, v.severity, status);
        }
      }

      res.json({ success: true, violationCount: violations.length });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to scan transactions" });
    }
  });

  app.post("/api/update-violation-status", (req, res) => {
    const { id, status } = req.body;
    db.prepare("UPDATE violations SET review_status = ? WHERE id = ?").run(status, id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
