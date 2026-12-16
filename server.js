import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 3000;

const voices = [
  "Kore",
  "Charon",
  "Fenrir",
  "Puck",
  "Aoede",
  "Leda",
  "Orus",
  "Zephyr"
];

function createServer() {
  const server = new McpServer({
    name: "otak-kotak-voice",
    version: "1.0.0"
  });

  server.registerTool(
    "list_voices",
    {
      description: "Menampilkan pilihan suara Gemini",
      inputSchema: {}
    },
    async () => ({
      content: [{
        type: "text",
        text: "Pilihan suara: " + voices.join(", ")
      }]
    })
  );

  server.registerTool(
    "generate_voice",
    {
      description: "Mengubah naskah menjadi suara WAV menggunakan Gemini TTS",
      inputSchema: {
        text: z.string().min(1).max(5000),
        voice: z.string().default("Kore"),
        style: z.string().optional()
      }
    },
    async ({ text, voice, style }) => {
      try {
        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": process.env.GEMINI_API_KEY
            },
            body: JSON.stringify({
              contents: [{
                role: "user",
                parts: [{
                  text: text,
                  ...(style ? {
                    speechMetadata: { style }
                  } : {})
                }]
              }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: voice
                    }
                  }
                }
              }
            })
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(JSON.stringify(result));
        }

        const audio = result.candidates?.[0]?.content?.parts
          ?.find(part => part.inlineData)?.inlineData?.data;

        if (!audio) {
          throw new Error("Audio tidak ditemukan");
        }

        return {
          content: [
            {
              type: "audio",
              data: audio,
              mimeType: "audio/wav"
            },
            {
              type: "text",
              text: "Audio OTAK KOTAK berhasil dibuat."
            }
          ]
        };

      } catch (error) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: error.message
          }]
        };
      }
    }
  );

  return server;
}

app.get("/", (req, res) => {
  res.send("OTAK KOTAK VOICE SERVER ONLINE");
});

app.post("/mcp", async (req, res) => {
  const server = createServer();

  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });

    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);

    res.on("close", () => {
      transport.close();
      server.close();
    });

  } catch (error) {
    console.error(error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "MCP Server Error"
      });
    }
  }
});

app.listen(PORT, () => {
  console.log("OTAK KOTAK MCP READY");
});
