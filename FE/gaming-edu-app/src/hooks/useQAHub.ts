import { useEffect, useState, useCallback, useRef } from "react";
import * as signalR from "@microsoft/signalr";
import Cookies from "js-cookie";
import { getHubUrl } from "@/lib/api";

export interface QAQuestion {
  id: string;
  roomId: string;
  playerId?: string | null;
  playerNickname: string;
  playerAvatar?: string | null;
  content: string;
  upvotes: number;
  status: string;
  senderRole: "PLAYER" | "HOST";
  hostReply?: string | null;
  repliedAt?: string | null;
  isPinned: boolean;
  isResolved: boolean;
  createdAt: string;
}

function normalizeQAItem(raw: any): QAQuestion {
  const status = String(raw?.status || raw?.Status || "PENDING").toUpperCase();
  const senderRoleRaw = String(raw?.senderRole || raw?.SenderRole || "PLAYER").toUpperCase();
  const senderRole: "PLAYER" | "HOST" = senderRoleRaw === "HOST" ? "HOST" : "PLAYER";
  const hostReply = raw?.hostReply ?? raw?.HostReply ?? null;
  const isPinned = Boolean(raw?.isPinned ?? raw?.IsPinned ?? status === "PINNED");
  const isResolved = Boolean(
    raw?.isResolved ?? raw?.IsResolved ?? (status === "RESOLVED" || Boolean(hostReply))
  );

  return {
    id: String(raw?.id || raw?.Id || ""),
    roomId: String(raw?.roomId || raw?.RoomId || ""),
    playerId: raw?.playerId || raw?.PlayerId || null,
    playerNickname:
      raw?.playerNickname ||
      raw?.PlayerNickname ||
      raw?.playerName ||
      raw?.PlayerName ||
      (senderRole === "HOST" ? "Chủ Phòng" : "Người tham gia"),
    playerAvatar: raw?.playerAvatar || raw?.PlayerAvatar || null,
    content: String(raw?.content || raw?.Content || ""),
    upvotes: Number(raw?.upvotes ?? raw?.Upvotes ?? 0),
    status,
    senderRole,
    hostReply,
    repliedAt: raw?.repliedAt || raw?.RepliedAt || null,
    isPinned,
    isResolved,
    createdAt: raw?.createdAt || raw?.CreatedAt || new Date().toISOString(),
  };
}

export function useQAHub(roomId: string | null) {
  const [questions, setQuestions] = useState<QAQuestion[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectionRef = useRef<signalR.HubConnection | null>(null);

  useEffect(() => {
    if (!roomId) {
      setQuestions([]);
      setIsConnected(false);
      return;
    }

    let isCancelled = false;
    let startPromise: Promise<void> | null = null;

    const token = Cookies.get("token");
    const newConnection = new signalR.HubConnectionBuilder()
      .withUrl(getHubUrl("/hubs/qa", process.env.NEXT_PUBLIC_QA_HUB_URL), {
        accessTokenFactory: () => token || "",
        transport:
          signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.None)
      .build();

    connectionRef.current = newConnection;

    newConnection.onreconnected(() => {
      if (!isCancelled) {
        setIsConnected(true);
        newConnection.invoke("JoinRoom", roomId).catch(() => {});
      }
    });

    const startTimer = setTimeout(() => {
      if (isCancelled) return;
      startPromise = newConnection.start();
      startPromise
        .then(() => {
          if (isCancelled) {
            newConnection.stop().catch(() => {});
            return;
          }
          setError(null);
          setIsConnected(true);
          newConnection.invoke("JoinRoom", roomId).catch(() => {});
        })
        .catch((err) => {
          const msg = String(err?.message || err || "");
          if (
            isCancelled ||
            err?.name === "AbortError" ||
            msg.includes("stopped during negotiation") ||
            msg.includes("stopped before the invocation")
          ) {
            return;
          }
          console.warn("QA Hub Connection Warning: ", err);
          setError("Không thể kết nối đến máy chủ Hỏi Đáp.");
        });
    }, 0);

    // ── Events ──
    newConnection.on("LoadQuestions", (loadedQuestions: any[]) => {
      const normalized = Array.isArray(loadedQuestions)
        ? loadedQuestions.map(normalizeQAItem)
        : [];
      setQuestions(normalized);
    });

    newConnection.on("QuestionAdded", (newQuestion: any) => {
      const normalized = normalizeQAItem(newQuestion);
      setQuestions((prev) => {
        if (prev.some((q) => q.id === normalized.id)) return prev;
        return [...prev, normalized];
      });
    });

    newConnection.on("QuestionUpdated", (updatedQuestion: any) => {
      const normalized = normalizeQAItem(updatedQuestion);
      setQuestions((prev) =>
        prev.map((q) => (q.id === normalized.id ? normalized : q))
      );
    });

    newConnection.on(
      "QuestionUpvoted",
      (data: { questionId?: string; QuestionId?: string; upvotes?: number; Upvotes?: number }) => {
        const qId = String(data?.questionId || data?.QuestionId || "");
        const count = Number(data?.upvotes ?? data?.Upvotes ?? 0);
        setQuestions((prev) =>
          prev.map((q) => (q.id === qId ? { ...q, upvotes: count } : q))
        );
      }
    );

    newConnection.on(
      "QuestionPinned",
      (data: { questionId?: string; QuestionId?: string; isPinned?: boolean; IsPinned?: boolean }) => {
        const qId = String(data?.questionId || data?.QuestionId || "");
        const pinned = Boolean(data?.isPinned ?? data?.IsPinned);
        setQuestions((prev) =>
          prev.map((q) => {
            if (q.id === qId) {
              return {
                ...q,
                isPinned: pinned,
                status: pinned
                  ? "PINNED"
                  : q.senderRole === "HOST"
                  ? "HOST_MSG"
                  : q.isResolved
                  ? "RESOLVED"
                  : "PENDING",
              };
            }
            if (pinned && q.isPinned) {
              return {
                ...q,
                isPinned: false,
                status:
                  q.senderRole === "HOST"
                    ? "HOST_MSG"
                    : q.isResolved
                    ? "RESOLVED"
                    : "PENDING",
              };
            }
            return q;
          })
        );
      }
    );

    newConnection.on("QuestionHidden", (questionId: string) => {
      const qId = String(questionId);
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
    });

    newConnection.on("QuestionResolved", (questionId: string) => {
      const qId = String(questionId);
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === qId ? { ...q, isResolved: true, status: q.isPinned ? "PINNED" : "RESOLVED" } : q
        )
      );
    });

    newConnection.on("QAError", (errMessage: string) => {
      setError(errMessage);
    });

    return () => {
      isCancelled = true;
      clearTimeout(startTimer);
      setIsConnected(false);
      if (startPromise) {
        startPromise
          .then(() => newConnection.stop().catch(() => {}))
          .catch(() => {});
      } else if (newConnection.state !== signalR.HubConnectionState.Disconnected) {
        newConnection.stop().catch(() => {});
      }
    };
  }, [roomId]);

  // ── Actions ──
  const askQuestion = useCallback(
    async (
      playerId: string | null | undefined,
      content: string,
      nickname?: string,
      avatarUrl?: string
    ) => {
      if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
        const validGuid =
          playerId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(playerId)
            ? playerId
            : null;
        await connectionRef.current.invoke("AskQuestion", validGuid, {
          content,
          nickname: nickname || null,
          avatarUrl: avatarUrl || null,
        });
      }
    },
    []
  );

  const sendHostMessage = useCallback(async (content: string) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("SendHostMessage", content);
    }
  }, []);

  const replyQuestion = useCallback(async (questionId: string, replyContent: string) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("ReplyQuestion", questionId, replyContent);
    }
  }, []);

  const upvoteQuestion = useCallback(async (questionId: string) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("UpvoteQuestion", questionId);
    }
  }, []);

  const pinQuestion = useCallback(async (questionId: string, isPinned: boolean) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("PinQuestion", questionId, isPinned);
    }
  }, []);

  const hideQuestion = useCallback(async (questionId: string) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("HideQuestion", questionId);
    }
  }, []);

  const resolveQuestion = useCallback(async (questionId: string) => {
    if (connectionRef.current?.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke("ResolveQuestion", questionId);
    }
  }, []);

  return {
    questions,
    isConnected,
    error,
    askQuestion,
    sendHostMessage,
    replyQuestion,
    upvoteQuestion,
    pinQuestion,
    hideQuestion,
    resolveQuestion,
  };
}
