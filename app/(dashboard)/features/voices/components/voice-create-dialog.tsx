import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import React, { useCallback } from "react";
import { VoiceCreateForm } from "./voice-create-form";
import { Button } from "@/components/ui/button";
import { useSubscriptionRequiredToast } from "../../billing/hooks/use-subscription-required-toast";
import { SUBSCRIPTION_REQUIRED } from "../../billing/lib/error-codes";
import { toast } from "sonner";

interface VoiceCreateDialogProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const VoiceCreateDialog = ({
  children,
  open,
  onOpenChange,
}: VoiceCreateDialogProps) => {
  const isMobile = useIsMobile();

  const showSubscriptionRequired = useSubscriptionRequiredToast();

  const handleError = useCallback(
    (message: string) => {
      if (message === SUBSCRIPTION_REQUIRED) {
        showSubscriptionRequired();
      } else {
        toast.error(message);
      }
    },
    [showSubscriptionRequired],
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        {children && (
          <SheetTrigger render={<div>{children}</div>}></SheetTrigger>
        )}

        <SheetContent side="bottom" className="overflow-hidden">
          <SheetHeader>
            <SheetTitle>Create custom voices</SheetTitle>
            <SheetDescription>
              Upload or record an audio sample to add a new voice to your
              library
            </SheetDescription>
          </SheetHeader>
          <VoiceCreateForm
            scrollable
            onError={handleError}
            footer={(submit) => (
              <SheetFooter>
                {submit}
                <SheetClose
                  render={<Button variant={"outline"}>Cancel</Button>}
                />
              </SheetFooter>
            )}
          />
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children && (
        <DialogTrigger render={<div>{children}</div>}></DialogTrigger>
      )}

      <DialogContent className="flex flex-col min-w-[calc(100vw-20rem)] overflow-hidden px-0 short:overflow-y-auto">
        <DialogHeader className="px-7 pt-2">
          <DialogTitle>Create custom voices</DialogTitle>
          <DialogDescription>
            Upload or record an audio sample to add a new voice to your library
          </DialogDescription>
        </DialogHeader>
        <VoiceCreateForm
          scrollable
          onError={handleError}
          footer={(submit) => (
            <SheetFooter>
              {submit}
              <SheetClose
                render={<Button variant={"outline"}>Cancel</Button>}
              />
            </SheetFooter>
          )}
        />
      </DialogContent>
    </Dialog>
  );
};

export default VoiceCreateDialog;
