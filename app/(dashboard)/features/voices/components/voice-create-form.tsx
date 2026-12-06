import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTRPC } from "@/trpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import locales from "locale-codes";
import { useDropzone } from "react-dropzone";
import {
  AlignLeft,
  AudioLines,
  ChevronDown,
  FileAudio,
  FolderOpen,
  Layers,
  Mic,
  Pause,
  Play,
  Tag,
  Upload,
  X,
} from "lucide-react";
import React from "react";
import { toast } from "sonner";
import z from "zod";
import {
  VOICE_CATEGORIES,
  VOICE_CATEGORY_LABELS,
} from "../../data/voice-categories";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { VoiceCategory } from "@/generated/prisma/enums";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import Link from "next/link";
import { VOICE_CONSENT_STATEMENT } from "@/lib/legal";
import { useAudioPlayback } from "@/hooks/use-audio-playback";
import { formatFileSize } from "@/lib/utils";
import { VoiceRecorder } from "./voice-recorder";
import { postJson, uploadFile } from "../lib/upload-voice";
import {
  MAX_UPLOAD_SIZE_BYTES,
  MAX_VOICE_DESCRIPTION_LENGTH,
  MAX_VOICE_NAME_LENGTH,
} from "@/lib/voice-upload";

const LANGUAGE_OPTIONS = locales.all
  .filter((l) => l.tag && l.tag.includes("-") && l.name)
  .map((l) => ({
    value: l.tag,
    label: l.location ? `${l.name} (${l.location})` : l.name,
  }));

const voiceCreateFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  file: z
    .instanceof(File, { message: "An audio file is required" })
    .nullable()
    .refine((f) => f !== null, "An audio file is required"),
  category: z.string().min(1, "A category is required"),
  language: z.string().min(1, "A language is required"),
  description: z.string(),
  consent: z
    .boolean()
    .refine((v) => v, "Confirm you have permission to clone this voice"),
});

function FileDropzone({
  file,
  onFileChange,
  isInvalid,
}: {
  file: File | null;
  onFileChange: (file: File | null) => void;
  isInvalid?: boolean;
}) {
  const { isPlaying, togglePlay } = useAudioPlayback(file);

  const { getRootProps, getInputProps, isDragActive, isDragReject } =
    useDropzone({
      accept: { "audio/*": [] },
      maxSize: MAX_UPLOAD_SIZE_BYTES,
      multiple: false,
      onDrop: (acceptedFiles) => {
        if (acceptedFiles.length > 0) {
          onFileChange(acceptedFiles[0]);
        }
      },
    });

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
          <FileAudio className="size-5 text-primary-text" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatFileSize(file.size)}
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size={"icon-sm"}
          onClick={togglePlay}
          aria-label={isPlaying ? "Pause audio" : "Play audio"}
        >
          {isPlaying ? (
            <Pause className="size-4" />
          ) : (
            <Play className="size-4" />
          )}
        </Button>

        <Button
          type="button"
          variant={"ghost"}
          size="icon-sm"
          onClick={() => onFileChange(null)}
          aria-label="Remove audio file"
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div
      {...getRootProps()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-lg border border-dashed bg-muted/30 px-6 py-8 transition-colors hover:border-primary/50 hover:bg-accent/40",
        isDragReject || isInvalid
          ? "border-destructive bg-destructive/5"
          : isDragActive
            ? "border-primary bg-primary/5"
            : "",
      )}
    >
      <input {...getInputProps()} />

      <div className="flex size-12 items-center justify-center rounded-full bg-primary/10">
        <AudioLines className="size-5 text-primary-text" />
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <p className="text-sm font-semibold tracking-tight">
          Upload your audio file
        </p>

        <p className="text-center text-xs text-muted-foreground">
          WAV, MP3, M4A, OGG, FLAC or WebM, max size 20MB
        </p>
      </div>

      <Button type="button" variant={"outline"}>
        <FolderOpen className="size-3.5" />
        Upload file
      </Button>
    </div>
  );
}

function LanguageCombobox({
  value,
  onChange,
  isInvalid,
}: {
  value: string;
  onChange: (value: string) => void;
  isInvalid: boolean;
}) {
  const selected = LANGUAGE_OPTIONS.find((l) => l.value === value) ?? null;

  return (
    <Combobox
      items={LANGUAGE_OPTIONS}
      value={selected}
      onValueChange={(item) => {
        if (item) onChange(item.value);
      }}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(item) => item.label}
    >
      <ComboboxInput
        id="language"
        placeholder="Search language"
        aria-invalid={isInvalid}
        className="h-10 w-full rounded-sm"
      />

      <ComboboxContent
        className={
          "rounded-sm ring-0 border-muted-foreground/5 shadow-muted-foreground/5 gap-4 flex flex-col"
        }
      >
        <ComboboxEmpty>No language found.</ComboboxEmpty>

        <ComboboxList>
          {(lang: (typeof LANGUAGE_OPTIONS)[number]) => (
            <ComboboxItem key={lang.value} value={lang}>
              {lang.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

interface VoiceCreateFormProps {
  scrollable?: boolean;
  footer?: (submit: React.ReactNode) => React.ReactNode;
  onError?: (message: string) => void;
}

export function VoiceCreateForm({
  scrollable,
  footer,
  onError,
}: VoiceCreateFormProps) {
  const trpc = useTRPC();

  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: async ({
      name,
      file,
      category,
      language,
      description,
      consent,
    }: {
      name: string;
      file: File;
      category: string;
      language: string;
      description?: string;
      consent: boolean;
    }) => {
      const { uploadId } = await uploadFile(file);

      return postJson("/api/voices/create", {
        uploadId,
        name,
        category,
        language,
        description,
        consent,
      });
    },
  });

  const form = useForm({
    defaultValues: {
      name: "",
      file: null as File | null,
      category: "GENERAL" as string,
      language: "en-US",
      description: "",
      consent: false,
    },
    validators: {
      onSubmit: voiceCreateFormSchema,
    },
    onSubmit: async ({ value }) => {
      try {
        await createMutation.mutateAsync({
          name: value.name,
          file: value.file!,
          category: value.category,
          language: value.language,
          description: value.description || undefined,
          consent: value.consent,
        });

        toast.success("Voice created successfully!");
        queryClient.invalidateQueries({
          queryKey: trpc.voices.getAll.queryKey(),
        });
        form.reset();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to create voice";

        if (onError) {
          onError(message);
        } else {
          toast.error(message);
        }
      }
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className={cn(
        "flex flex-col",
        scrollable ? "min-h-0 flex-1 short:flex-none" : "gap-5",
      )}
    >
      <div
        className={cn(
          scrollable
            ? "flex min-h-0 flex-col gap-5 overflow-y-auto px-4 pb-5 [scrollbar-width:thin] sm:px-6 short:shrink-0 short:overflow-visible"
            : "flex flex-col gap-5",
        )}
      >
        <form.Field name="file">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <Tabs defaultValue={"upload"}>
                  <TabsList className={"h-10! w-full rounded-lg"}>
                    <TabsTrigger value={"upload"}>
                      <Upload className="size-3.5" />
                      Upload
                    </TabsTrigger>
                    <TabsTrigger value={"record"}>
                      <Mic className="size-3.5" />
                      Record
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="upload">
                    <FileDropzone
                      file={field.state.value}
                      onFileChange={field.handleChange}
                      isInvalid={isInvalid}
                    />
                  </TabsContent>
                  <TabsContent value="record">
                    <VoiceRecorder
                      file={field.state.value}
                      onFileChange={field.handleChange}
                      isInvalid={isInvalid}
                    />
                  </TabsContent>
                </Tabs>

                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="name">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Voice label</FieldLabel>
                <div className="relative flex items-center">
                  <InputGroup className="">
                    <InputGroupAddon
                      align={"inline-start"}
                      className="items-center "
                    >
                      <Tag className="size-4 text-muted-foreground" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id={field.name}
                      placeholder="e.g. Warm narrator"
                      maxLength={MAX_VOICE_NAME_LENGTH}
                      aria-invalid={isInvalid}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                    />
                  </InputGroup>
                </div>

                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field name="category">
            {(field) => {
              const isInvalid =
                field.state.meta.isTouched && !field.state.meta.isValid;

              return (
                <Field data-invalid={isInvalid}>
                  <FieldLabel htmlFor="category">Category</FieldLabel>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <InputGroup>
                          <InputGroupAddon>
                            <Layers className="size-4 text-muted-foreground" />
                          </InputGroupAddon>
                          <InputGroupInput
                            readOnly
                            value={
                              VOICE_CATEGORY_LABELS[
                                field.state.value as VoiceCategory
                              ] ?? "Select category..."
                            }
                          />
                          <ChevronDown className="size-4 text-muted-foreground pr-2" />
                        </InputGroup>
                      }
                    ></DropdownMenuTrigger>

                    <DropdownMenuContent align="start" className="min-w-48">
                      {VOICE_CATEGORIES.map((cat) => (
                        <DropdownMenuItem
                          key={cat}
                          onClick={() => {
                            field.setValue(cat);
                          }}
                        >
                          {VOICE_CATEGORY_LABELS[cat]}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                </Field>
              );
            }}
          </form.Field>

          <form.Field name="language">
            {(field) => {
              const isInvalid =
                field.state.meta.isTouched && !field.state.meta.isValid;

              return (
                <Field data-invalid={isInvalid}>
                  <FieldLabel htmlFor="language">Language</FieldLabel>
                  <LanguageCombobox
                    value={field.state.value}
                    onChange={field.handleChange}
                    isInvalid={isInvalid}
                  />

                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                </Field>
              );
            }}
          </form.Field>
        </div>

        <form.Field name="description">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </FieldLabel>
                <div className="relative flex items-start">
                  <div className="pointer-events-none absolute top-0 left-0 z-10 flex h-10 w-10 items-center justify-center">
                    <AlignLeft className="size-4 text-muted-foreground" />
                  </div>

                  <InputGroup>
                    <InputGroupTextarea
                      id={field.name}
                      placeholder="Tone, accent, ideal use…"
                      maxLength={MAX_VOICE_DESCRIPTION_LENGTH}
                      aria-invalid={isInvalid}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                      className="min-h-20 resize-none pl-10"
                      rows={3}
                    />
                  </InputGroup>
                </div>

                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="consent">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;

            return (
              <Field data-invalid={isInvalid}>
                <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                  <Checkbox
                    id={field.name}
                    checked={field.state.value}
                    onCheckedChange={(checked) => {
                      field.handleChange(checked === true);
                      field.handleBlur();
                    }}
                    aria-invalid={isInvalid}
                    className="mt-0.5"
                  />
                  <label
                    htmlFor={field.name}
                    className="text-sm leading-snug text-muted-foreground"
                  >
                    {VOICE_CONSENT_STATEMENT} I agree to the{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Terms
                    </Link>{" "}
                    and{" "}
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </label>
                </div>

                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>
      </div>

      {/* Outside the scrolling body so the submit button stays visible. */}
      <form.Subscribe
        selector={(s) => ({
          isSubmitting: s.isSubmitting,
        })}
      >
        {({ isSubmitting }) => {
          const submitButton = (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating..." : "Create Voice"}
            </Button>
          );

          return footer ? footer(submitButton) : submitButton;
        }}
      </form.Subscribe>
    </form>
  );
}
