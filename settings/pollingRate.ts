
export let pollingrate : "2Hz" | "1Hz" | "0.5Hz" | "0.3Hz" | "0.1Hz" = "1Hz";
export const setPollingRate = (value: "2Hz" | "1Hz" | "0.5Hz" | "0.3Hz" | "0.1Hz") => pollingrate = value;

export const pollingRateOptions = {
    pollingRateLimits: {
    "2Hz": {
      "intervalMs": 500,
      "maxDurationMs": 900000
    },
    "1Hz": {
      "intervalMs": 1000,
      "maxDurationMs": 1800000
    },
    "0.5Hz": {
      "intervalMs": 2000,
      "maxDurationMs": 3600000
    },
    "0.3Hz": {
      "intervalMs": 3333,
      "maxDurationMs": 6000000
    },
    "0.1Hz": {
      "intervalMs": 10000,
      "maxDurationMs": 18000000
    }
  }
}