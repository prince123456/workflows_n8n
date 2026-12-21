"""QLoRA supervised fine-tuning with Hugging Face transformers + peft + trl.

Needs a CUDA GPU. Run on Colab / a cloud GPU:

    pip install -r requirements-gpu.txt
    python -m scripts.train_lora --config configs/qlora.yaml

Only the loss on the assistant reply is trained (the prompt is masked), so
the model learns how to answer, not how customers write.
"""
from __future__ import annotations

import argparse

import yaml


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="configs/qlora.yaml")
    cfg = yaml.safe_load(open(ap.parse_args().config))

    import torch
    from datasets import load_dataset
    from peft import LoraConfig
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from trl import SFTConfig, SFTTrainer

    tok = AutoTokenizer.from_pretrained(cfg["base_model"])
    tok.pad_token = tok.pad_token or tok.eos_token
    bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported()
    quant = BitsAndBytesConfig(
        load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.bfloat16 if bf16 else torch.float16,
    ) if cfg.get("load_in_4bit") else None
    model = AutoModelForCausalLM.from_pretrained(cfg["base_model"], quantization_config=quant, device_map="auto")

    ds = load_dataset("json", data_files={"train": cfg["train_file"], "validation": cfg["val_file"]})
    ds = ds.remove_columns(["meta"])

    trainer = SFTTrainer(
        model=model,
        processing_class=tok,
        train_dataset=ds["train"],
        eval_dataset=ds["validation"],
        peft_config=LoraConfig(r=cfg["lora_r"], lora_alpha=cfg["lora_alpha"], lora_dropout=cfg["lora_dropout"],
                               target_modules=cfg["target_modules"], task_type="CAUSAL_LM"),
        args=SFTConfig(
            output_dir=cfg["output_dir"], num_train_epochs=cfg["epochs"], learning_rate=cfg["learning_rate"],
            per_device_train_batch_size=cfg["batch_size"], gradient_accumulation_steps=cfg["grad_accum"],
            max_length=cfg["max_seq_length"], assistant_only_loss=True,
            eval_strategy="steps", eval_steps=cfg["eval_steps"], logging_steps=10, save_strategy="epoch",
            bf16=bf16, fp16=not bf16, seed=cfg["seed"], report_to="none",
            gradient_checkpointing=True, lr_scheduler_type="cosine", warmup_ratio=0.05,
        ),
    )
    trainer.train()
    trainer.save_model(cfg["output_dir"])
    tok.save_pretrained(cfg["output_dir"])
    print("saved adapter to", cfg["output_dir"])


if __name__ == "__main__":
    main()
