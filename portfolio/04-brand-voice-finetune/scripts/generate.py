"""Generate replies for the validation set from the base model or the tuned adapter.

    python -m scripts.generate --out outputs/base.jsonl
    python -m scripts.generate --adapter outputs/kaveri-support-lora --out outputs/tuned.jsonl
"""
from __future__ import annotations

import argparse
import json

import yaml


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="configs/qlora.yaml")
    ap.add_argument("--adapter")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    cfg = yaml.safe_load(open(a.config))

    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(cfg["base_model"])
    model = AutoModelForCausalLM.from_pretrained(cfg["base_model"], torch_dtype=torch.float16, device_map="auto")
    if a.adapter:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, a.adapter)
    model.eval()

    rows = [json.loads(l) for l in open(cfg["val_file"]) if l.strip()]
    with open(a.out, "w") as f:
        for r in rows:
            prompt = tok.apply_chat_template(r["messages"][:2], tokenize=False, add_generation_prompt=True)
            ids = tok(prompt, return_tensors="pt").to(model.device)
            with torch.no_grad():
                gen = model.generate(**ids, max_new_tokens=160, do_sample=False)
            reply = tok.decode(gen[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
            f.write(json.dumps({"reply": reply, "meta": r["meta"]}) + "\n")
    print("wrote", a.out)


if __name__ == "__main__":
    main()
